import { error, sesion, exigir, auditar, manejar } from '@/lib/auth';
import { leerConfigEscaner, sanearConfigTicket } from '@/lib/escaner/configEmpresa';

export const runtime = 'nodejs';

/**
 * GET /api/scan/config -> empresa (nombre, RFC, moneda, tasa IVA) +
 *   configuracion de ticket de la empresa. Cualquier usuario logeado.
 * PUT /api/scan/config -> guarda estilo/leyenda/QR/modo IVA.
 *   Solo roles con config.ver (admin y supervisor).
 *
 * Lo de cada dispositivo (modo de entrada, impresora, papel) no va
 * aqui: vive en localStorage del equipo.
 */
async function leer(request) {
  const { perfil, sb } = await sesion(request);
  exigir(perfil, 'productos.ver');
  const { empresa, ticket } = await leerConfigEscaner(sb, perfil.empresa_id);
  return Response.json({ ok: true, empresa, ticket });
}

async function guardar(request) {
  const { perfil, sb } = await sesion(request);
  exigir(perfil, 'config.ver');
  let cuerpo;
  try {
    cuerpo = await request.json();
  } catch {
    return error('Cuerpo JSON invalido');
  }
  const ticket = sanearConfigTicket(cuerpo.ticket || cuerpo);
  const { error: err } = await sb.from('configuracion').upsert(
    { empresa_id: perfil.empresa_id, clave: 'ticket_escaner', valor: JSON.stringify(ticket) },
    { onConflict: 'empresa_id,clave' },
  );
  if (err) return error('No se pudo guardar: ' + err.message, 500);
  await auditar(sb, perfil, {
    accion: 'escaner.config_ticket',
    entidad: 'empresa',
    entidadId: perfil.empresa_id,
    detalle: JSON.stringify(ticket),
  });
  return Response.json({ ok: true, ticket });
}

export const GET = manejar(leer);
export const PUT = manejar(guardar);
