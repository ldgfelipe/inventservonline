import { error, sesion, exigir, auditar, manejar } from '@/lib/auth';

export const runtime = 'nodejs';

/**
 * POST /api/scan/movimiento
 * { producto_id, tipo: 'entrada'|'salida'|'ajuste', cantidad, motivo?, almacen_id? }
 *
 * Movimientos de inventario desde el escaner movil, para cualquier
 * usuario logeado con el permiso correspondiente, en todos los
 * paquetes. La empresa y el usuario salen de la sesion, nunca del
 * cliente. Se usa la misma funcion transaccional registrar_movimiento
 * del panel (kardex valorizado por costo promedio, FOR UPDATE).
 *
 * - entrada: cantidad > 0 que entra. Precio = costo del catalogo.
 * - salida:  cantidad > 0 que sale. Precio = precio de venta.
 * - ajuste:  cantidad = conteo fisico final (>= 0). El servidor lee
 *   el stock actual y registra la diferencia como entrada o salida
 *   con concepto 'ajuste_conteo' y el motivo en la observacion, para
 *   que el kardex explique el ajuste. Si el conteo ya cuadra, no se
 *   registra movimiento.
 */
async function registrar(request) {
  const { perfil, sb, sbRpc } = await sesion(request);
  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return error('Cuerpo JSON invalido');
  }

  const tipo = String(cuerpo.tipo || '');
  if (!['entrada', 'salida', 'ajuste'].includes(tipo)) {
    return error('Tipo de movimiento invalido');
  }
  // El ajuste puede mover en cualquier direccion: se exige el permiso
  // de entrada (los roles que operan inventario tienen ambos).
  exigir(perfil, tipo === 'salida' ? 'movimientos.salida' : 'movimientos.entrada');

  const productoId = cuerpo.producto_id;
  if (!productoId) return error('Falta el producto');
  const cantidad = Number(cuerpo.cantidad);
  if (!Number.isFinite(cantidad) || cantidad < 0 || (tipo !== 'ajuste' && cantidad <= 0)) {
    return error(tipo === 'ajuste' ? 'El conteo no puede ser negativo' : 'La cantidad debe ser mayor a cero');
  }
  const motivo = cuerpo.motivo ? String(cuerpo.motivo).trim().slice(0, 300) : null;
  if (tipo === 'ajuste' && !motivo) return error('El ajuste necesita un motivo');

  // El producto y el almacen deben pertenecer a mi empresa.
  const { data: producto } = await sb
    .from('productos')
    .select('id, nombre, stock_actual, precio_compra, precio_venta')
    .eq('id', productoId)
    .eq('empresa_id', perfil.empresa_id)
    .maybeSingle();
  if (!producto) return error('Producto no encontrado en tu empresa', 404);

  let almacenId = cuerpo.almacen_id || null;
  if (almacenId) {
    const { data: alm } = await sb.from('almacenes').select('id')
      .eq('id', almacenId).eq('empresa_id', perfil.empresa_id).maybeSingle();
    if (!alm) return error('El almacen no pertenece a tu empresa');
  }

  // Traducir el ajuste a entrada/salida por la diferencia.
  let tipoRpc = tipo;
  let cantidadRpc = cantidad;
  let concepto = null;
  let observacion = motivo;
  if (tipo === 'ajuste') {
    const actual = Number(producto.stock_actual) || 0;
    const diferencia = cantidad - actual;
    if (diferencia === 0) {
      return Response.json({
        ok: true,
        sin_cambio: true,
        stock_actual: actual,
        producto: producto.nombre,
        mensaje: 'El conteo ya cuadra con el sistema; no se registro movimiento.',
      });
    }
    tipoRpc = diferencia > 0 ? 'entrada' : 'salida';
    cantidadRpc = Math.abs(diferencia);
    concepto = 'ajuste_conteo';
    observacion = `Ajuste por conteo: de ${actual} a ${cantidad}. Motivo: ${motivo}`;
  }

  const precio = tipoRpc === 'entrada'
    ? Number(producto.precio_compra) || 0
    : Number(producto.precio_venta) || 0;

  const args = {
    p_producto: productoId,
    p_tipo: tipoRpc,
    p_cantidad: cantidadRpc,
    p_precio: precio,
    p_observacion: observacion,
    p_proveedor: null,
    p_concepto: concepto,
    p_documento: null,
    p_almacen: almacenId,
  };

  let { data, error: err } = await sbRpc.rpc('registrar_movimiento', args);

  // Compatibilidad con bases sin migracion 015/010, igual que /api/movimientos.
  if (err && /registrar_movimiento|argument|schema cache/i.test(err.message)) {
    const { p_almacen, p_concepto, p_documento, ...basicos } = args;
    ({ data, error: err } = await sbRpc.rpc('registrar_movimiento', basicos));
  }

  if (err) {
    if (/insuficiente/i.test(err.message)) return error(err.message, 409);
    return error('No se pudo registrar: ' + err.message, 500);
  }

  await auditar(sb, perfil, {
    accion: 'escaner.movimiento.' + tipo,
    entidad: 'producto',
    entidadId: productoId,
    detalle: tipo === 'ajuste'
      ? `ajuste a ${cantidad} (${observacion})`
      : `${tipo} de ${cantidad} desde escaner`,
  });

  return Response.json({
    ok: true,
    tipo,
    stock_actual: data.stock_actual,
    producto: data.nombre || producto.nombre,
  }, { status: 201 });
}

export const POST = manejar(registrar);
