import { error, sesion, exigir, auditar, manejar } from '@/lib/auth';
import { exigirModulo } from '@/lib/licenciamiento';

export const runtime = 'nodejs';

/* GET /api/ventas -> ventas de mi empresa */
async function listar(request) {
  const { perfil, sb } = await sesion(request);
  exigir(perfil, 'ventas.ver');
  const { searchParams } = new URL(request.url);
  const limite = Math.min(Number(searchParams.get('limite')) || 200, 1000);
  const { data, error: err } = await sb.from('ventas')
    .select('*, clientes(nombre)')
    .eq('empresa_id', perfil.empresa_id)
    .order('fecha', { ascending: false })
    .limit(limite);
  if (err) {
    if (/ventas|does not exist|schema cache/i.test(err.message)) return Response.json({ ok: true, ventas: [] });
    return error(err.message, 500);
  }
  const ventas = (data || []).map((v) => ({
    ...v,
    cliente_nombre: v.clientes ? v.clientes.nombre : null,
    clientes: undefined,
  }));
  return Response.json({ ok: true, ventas });
}

/* POST /api/ventas { cliente_id?, items:[{producto_id,cantidad,precio_unitario,descuento}], descuento?, impuesto?, notas?, almacen_id? } */
async function crear(request) {
  const { perfil, sb, sbRpc } = await sesion(request);
  exigir(perfil, 'ventas.crear');
  await exigirModulo(sb, perfil, 'pos');
  let cuerpo; try { cuerpo = await request.json(); } catch { return error('Cuerpo JSON invalido'); }
  const items = Array.isArray(cuerpo.items) ? cuerpo.items : [];
  if (!items.length) return error('La venta debe tener al menos un producto');

  // Validacion en servidor (antes el POS fijaba precios, descuentos e
  // impuestos y el servidor los sumaba tal cual): un cliente modificado
  // podia vender a $0 o con descuentos mayores al subtotal.
  let subtotalEstimado = 0;
  for (const it of items) {
    const cantidad = Number(it.cantidad);
    const precio = Number(it.precio_unitario);
    const desc = Number(it.descuento) || 0;
    if (!Number.isFinite(cantidad) || cantidad <= 0) return error('Cantidad invalida en un producto');
    // Precio 0 se permite (productos sin precio de venta en el POS
    // lo mandan como 0); lo que se bloquea es precio negativo.
    if (!Number.isFinite(precio) || precio < 0) return error('El precio no puede ser negativo');
    if (!Number.isFinite(desc) || desc < 0 || desc > precio * cantidad) {
      return error('Descuento invalido en un producto');
    }
    subtotalEstimado += precio * cantidad - desc;
  }
  const descuentoGlobal = Number(cuerpo.descuento) || 0;
  const impuesto = Number(cuerpo.impuesto) || 0;
  if (descuentoGlobal < 0 || descuentoGlobal > subtotalEstimado) {
    return error('El descuento total no puede superar el subtotal');
  }
  if (impuesto < 0) return error('El impuesto no puede ser negativo');
  if (subtotalEstimado - descuentoGlobal + impuesto < 0) {
    return error('El total de la venta no puede ser negativo');
  }

  // El cliente, proveedor y almacen deben pertenecer a mi empresa.
  if (cuerpo.cliente_id) {
    const { data: cli } = await sb.from('clientes').select('id')
      .eq('id', cuerpo.cliente_id).eq('empresa_id', perfil.empresa_id).maybeSingle();
    if (!cli) return error('El cliente no pertenece a tu empresa');
  }
  if (cuerpo.almacen_id) {
    const { data: alm } = await sb.from('almacenes').select('id')
      .eq('id', cuerpo.almacen_id).eq('empresa_id', perfil.empresa_id).maybeSingle();
    if (!alm) return error('El almacen no pertenece a tu empresa');
  }

  try {
    const { data, error: err } = await sbRpc.rpc('registrar_venta', {
      p_cliente: cuerpo.cliente_id || null,
      p_items: items,
      p_descuento: Number(cuerpo.descuento) || 0,
      p_impuesto: Number(cuerpo.impuesto) || 0,
      p_notas: cuerpo.notas || null,
      p_almacen: cuerpo.almacen_id || null,
    });
    if (err) return error(err.message, 400);
    await auditar(sb, perfil, { accion: 'venta.crear', entidad: 'venta', entidadId: data.venta_id, detalle: `total ${data.total}` });
    return Response.json({ ok: true, ...data }, { status: 201 });
  } catch (e) {
    return error(e.message || 'Error al registrar la venta', 400);
  }
}

export const GET = manejar(listar);
export const POST = manejar(crear);
