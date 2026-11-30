/* Cookie de sesion para el middleware (puerta de /panel y /renderer).
   La fija SOLO el servidor, con HttpOnly, para que ningun script del
   navegador (incluido un XSS en el renderer) pueda leerla ni robarla
   con document.cookie. La API sigue usando el Bearer de localStorage
   (flujo actual de Supabase); esta cookie solo es la llave de paso
   del middleware, que comprueba su existencia, no su valor.
   Max-Age 7 dias (antes 1 ano): el access_token se renueva con el
   refresh token y /api/auth/refresh vuelve a fijar la cookie. */

export const NOMBRE_COOKIE_SESION = 'invetser_token';
export const MAX_AGE_COOKIE_SESION = 7 * 24 * 60 * 60; // 7 dias

function esProduccion() {
  return process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production';
}

export function cookieSesion(token) {
  const partes = [
    `${NOMBRE_COOKIE_SESION}=${token}`,
    'Path=/',
    `Max-Age=${MAX_AGE_COOKIE_SESION}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (esProduccion()) partes.push('Secure');
  return partes.join('; ');
}

export function cookieSesionVacia() {
  const partes = [
    `${NOMBRE_COOKIE_SESION}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (esProduccion()) partes.push('Secure');
  return partes.join('; ');
}

/* Email de la cuenta demo publica. Desactivada el 2026-11-28: su
   contrasena estaba publicada en el repo y en la landing. El login
   la rechaza y sql/043_desactivar_demo.sql borra su perfil/usuario. */
export const EMAIL_DEMO_DESACTIVADO = 'demo@abarrotes.com';
