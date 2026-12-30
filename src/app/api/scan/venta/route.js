import { error, sesion, exigir, auditar, manejar } from '@/lib/auth';
import { leerConfigEscaner } from '@/lib/escaner/configEmpresa';

export const runtime = 'nodejs';

/**
 * POST /api/scan/venta
 * { items: [{ producto_id, cantidad }], metodo_pago, pago_recibido?, almacen_id? }
 *
 * Venta rapida desde el escaner movil. Decision del dueno (2026-12-28):
 * el escaner esta disponible en TODOS los paquetes, por eso esta ruta
 * NO exige el modulo 'pos' como /api/ventas; exige el permiso
 * ventas.crear del rol.
 *
 * Seguridad: el cliente solo manda producto y cantidad. Los precios
 * salen del catalogo de la empresa en el servidor (nunca del cliente),
 * el IVA se calcula con la tasa de la empresa y el modo configurado
 * (incluido/agregado), y la venta se registra con la funcion
 * transaccional registrar_venta (valida stock con FOR UPDATE, genera
 * folio y kardex). Al cobrar se registra el cobro y se salda la
 * cuenta por cobrar que crea registrar_venta.
 *
 * Respuesta: datos completos para imprimir el ticket sin volver a
 * consultar (folio, partidas con nombre y precio, totales, cambio).
 */
const METODOS = ['efectivo', 'tarjeta', 'transferencia', 'otro'];

function redondear(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function crear(request) {
  const { perfil, sb, sbRpc } = await sesion(request);
  exigir(perfil, 'ventas.crear');

  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return error('Cuerpo JSON invalido');
  }

  const itemsEntrada = Array.isArray(cuerpo.items) ? cuerpo.items : [];
  if (!itemsEntrada.length) return error('La venta debe tener al menos un producto');
  if (itemsEntrada.length > 200) return error('Demasiadas partidas en una venta');

  const metodo = METODOS.includes(cuerpo.metodo_pago) ? cuerpo.metodo_pago : 'efectivo';

  // Consolidar cantidades por producto (escanear dos veces suma).
  const porProducto = new Map();
  for (const it of itemsEntrada) {
    const cantidad = Number(it.cantidad);
    if (!it.producto_id) return error('Falta el producto en una partida');
    if (!Number.isFinite(cantidad) || cantidad <= 0) return error('Cantidad invalida en un producto');
    porProducto.set(it.producto_id, (porProducto.get(it.producto_id) || 0) + cantidad);
  }

  // Precios del catalogo, scoped por empresa.
  const ids = [...porProducto.keys()];
  const { data: productos, error: errProd } = await sb
    .from('productos')
    .select('id, nombre, codigo, precio_venta, stock_actual')
    .eq('empresa_id', perfil.empresa_id)
    .in('id', ids);
  if (errProd) return error('Error consultando productos: ' + errProd.message, 500);
  const catalogo = new Map((productos || []).map((p) => [p.id, p]));

  const items = [];
  let subtotal = 0;
  for (const [productoId, cantidad] of porProducto) {
    const p = catalogo.get(productoId);
    if (!p) return error('Un producto no pertenece a tu empresa', 404);
    const precio = redondear(p.precio_venta);
    const sub = redondear(precio * cantidad);
    subtotal = redondear(subtotal + sub);
    items.push({
      producto_id: productoId,
      nombre: p.nombre,
      codigo: p.codigo || null,
      cantidad,
      precio_unitario: precio,
      descuento: 0,
      subtotal: sub,
    });
  }

  // Almacen opcional, de mi empresa.
  let almacenId = cuerpo.almacen_id || null;
  if (almacenId) {
    const { data: alm } = await sb.from('almacenes').select('id')
      .eq('id', almacenId).eq('empresa_id', perfil.empresa_id).maybeSingle();
    if (!alm) return error('El almacen no pertenece a tu empresa');
  }

  // IVA segun tasa y modo de la empresa.
  const { empresa, ticket } = await leerConfigEscaner(sb, perfil.empresa_id);
  const tasa = Number(empresa.tasa_iva) || 0;
  let impuesto = 0;
  let ivaIncluido = 0;
  if (tasa > 0) {
    if (ticket.iva_modo === 'agregado') {
      impuesto = redondear(subtotal * tasa / 100);
    } else {
      // El precio ya trae IVA: solo se desglosa para el ticket.
      ivaIncluido = redondear(subtotal - subtotal / (1 + tasa / 100));
    }
  }
  const total = redondear(subtotal + impuesto);

  // Pago en efectivo: validar que alcance y calcular cambio.
  let pagoRecibido = null;
  let cambio = null;
  if (metodo === 'efectivo' && cuerpo.pago_recibido != null && cuerpo.pago_recibido !== '') {
    pagoRecibido = redondear(cuerpo.pago_recibido);
    if (!Number.isFinite(pagoRecibido) || pagoRecibido < total) {
      return error('El pago recibido no alcanza para el total');
    }
    cambio = redondear(pagoRecibido - total);
  }

  const notas = 'Venta rapida escaner - pago: ' + metodo;
  const { data, error: err } = await sbRpc.rpc('registrar_venta', {
    p_cliente: null,
    p_items: items.map((i) => ({
      producto_id: i.producto_id,
      cantidad: i.cantidad,
      precio_unitario: i.precio_unitario,
      descuento: 0,
    })),
    p_descuento: 0,
    p_impuesto: impuesto,
    p_notas: notas,
    p_almacen: almacenId,
  });
  if (err) {
    if (/insuficiente/i.test(err.message)) return error(err.message, 409);
    return error(err.message, 400);
  }

  // Registrar el cobro y saldar la CxC que crea registrar_venta.
  // Si esto falla, la venta ya existe: se avisa, no se finge exito total.
  let avisoCobro = null;
  try {
    const { error: errCobro } = await sb.from('cobros').insert({
      empresa_id: perfil.empresa_id,
      cliente_id: null,
      venta_id: data.venta_id,
      monto: data.total,
      metodo,
      referencia: 'Escaner ' + data.numero,
      usuario_id: perfil.id,
    });
    if (errCobro) throw new Error(errCobro.message);
    const { error: errCxc } = await sb.from('cuentas_por_cobrar')
      .update({ monto_cobrado: data.total, saldo: 0, estado: 'pagada' })
      .eq('empresa_id', perfil.empresa_id)
      .eq('venta_id', data.venta_id);
    if (errCxc) throw new Error(errCxc.message);
  } catch (e) {
    avisoCobro = 'La venta se registro pero el cobro no se pudo asentar: ' + e.message;
  }

  await auditar(sb, perfil, {
    accion: 'escaner.venta',
    entidad: 'venta',
    entidadId: data.venta_id,
    detalle: `${data.numero} total ${data.total} pago ${metodo}`,
  });

  return Response.json({
    ok: true,
    venta_id: data.venta_id,
    numero: data.numero,
    fecha: new Date().toISOString(),
    items,
    subtotal,
    descuento: 0,
    impuesto,
    iva_incluido: ivaIncluido,
    tasa_iva: tasa,
    total: Number(data.total),
    metodo_pago: metodo,
    pago_recibido: pagoRecibido,
    cambio,
    cajero: perfil.nombre,
    empresa: {
      nombre: empresa.nombre,
      rif: empresa.rif || null,
      moneda: empresa.moneda || 'MXN',
    },
    aviso: avisoCobro,
  }, { status: 201 });
}

export const POST = manejar(crear);
