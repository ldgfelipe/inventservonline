import { conJwt } from '@/lib/supabase';
import { error, tokenDe } from '@/lib/auth';
import { cookieSesionVacia } from '@/lib/cookies';

export const runtime = 'nodejs';

/* POST /api/auth/logout */
export async function POST(request) {
  const token = tokenDe(request);
  if (token) {
    // Revoca la sesion; si falla, el cliente igual borra sus tokens
    await conJwt(token).auth.signOut().catch(() => {});
  }
  // Borra tambien la cookie HttpOnly (el cliente no puede borrarla
  // con document.cookie porque es HttpOnly).
  const respuesta = Response.json({ ok: true });
  respuesta.headers.append('Set-Cookie', cookieSesionVacia());
  return respuesta;
}
