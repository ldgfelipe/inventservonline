-- ============================================================
-- 043 — Desactivar la cuenta demo publica (2026-11-28)
-- Ejecutar MANUALMENTE en el SQL Editor de Supabase (produccion).
-- El despliegue de Vercel NO aplica migraciones SQL.
--
-- Que hace:
--  1. Borra el perfil demo (sin perfil, sesion() rechaza al usuario).
--  2. Borra el usuario demo de auth.users (cascada: identidades).
--  3. Desactiva la empresa demo (activo=false) sin borrar sus
--     productos/ventas, por si quieres conservar los datos de ejemplo.
-- El login ademas rechaza demo@abarrotes.com en el codigo
-- (src/lib/cookies.js / src/app/api/auth/login/route.js), asi que
-- aunque este SQL no se haya corrido aun, la demo ya no entra.
-- ============================================================

delete from public.perfiles
where id in (select id from auth.users where email = 'demo@abarrotes.com');

update public.empresas
set activo = false
where email = 'demo@abarrotes.com';

delete from auth.users where email = 'demo@abarrotes.com';

-- Verificacion (debe devolver 0 filas):
-- select id, email from auth.users where email = 'demo@abarrotes.com';
-- select id from public.perfiles where id in
--   (select id from auth.users where email = 'demo@abarrotes.com');
