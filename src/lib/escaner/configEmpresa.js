/* Configuracion del escaner/ticket por empresa (servidor).
   Se guarda en la tabla existente `configuracion` (empresa_id, clave,
   valor) con clave 'ticket_escaner' y valor JSON: no necesita
   migracion nueva. */

export const CONFIG_TICKET_DEFECTO = {
  estilo: 'clasico', // clasico | moderno | minimalista | compacto | abarrotes
  leyenda: 'Gracias por su compra',
  qr_modo: 'folio', // folio | url | ninguno
  iva_modo: 'incluido', // incluido: el precio ya trae IVA; agregado: se suma al total
};

const ESTILOS = ['clasico', 'moderno', 'minimalista', 'compacto', 'abarrotes'];
const QR_MODOS = ['folio', 'url', 'ninguno'];
const IVA_MODOS = ['incluido', 'agregado'];

export function sanearConfigTicket(entrada) {
  const c = entrada && typeof entrada === 'object' ? entrada : {};
  return {
    estilo: ESTILOS.includes(c.estilo) ? c.estilo : CONFIG_TICKET_DEFECTO.estilo,
    leyenda: typeof c.leyenda === 'string'
      ? c.leyenda.trim().slice(0, 120)
      : CONFIG_TICKET_DEFECTO.leyenda,
    qr_modo: QR_MODOS.includes(c.qr_modo) ? c.qr_modo : CONFIG_TICKET_DEFECTO.qr_modo,
    iva_modo: IVA_MODOS.includes(c.iva_modo) ? c.iva_modo : CONFIG_TICKET_DEFECTO.iva_modo,
  };
}

/* Lee empresa (para el ticket) + config de ticket guardada. */
export async function leerConfigEscaner(sb, empresaId) {
  let empresa = null;
  // tasa_iva y moneda llegaron con migraciones; reintentar sin ellas.
  for (const cols of ['nombre, rif, moneda, tasa_iva', 'nombre, rif, moneda', 'nombre, rif']) {
    const { data, error: err } = await sb.from('empresas')
      .select(cols).eq('id', empresaId).maybeSingle();
    if (!err) { empresa = data; break; }
  }
  if (!empresa) empresa = { nombre: 'Inventser', rif: null };
  if (empresa.moneda === undefined) empresa.moneda = 'MXN';
  if (empresa.tasa_iva === undefined) empresa.tasa_iva = 0;

  let ticket = { ...CONFIG_TICKET_DEFECTO };
  try {
    const { data } = await sb.from('configuracion')
      .select('valor')
      .eq('empresa_id', empresaId)
      .eq('clave', 'ticket_escaner')
      .maybeSingle();
    if (data && data.valor) ticket = sanearConfigTicket(JSON.parse(data.valor));
  } catch { /* sin config guardada: defaults */ }

  return { empresa, ticket };
}
