-- ============================================================
--  Migracion 044: dejar una sola firma de registrar_movimiento
--
--  Las migraciones 001, 010 y 015 crearon versiones de la funcion
--  con 6, 8 y 9 parametros. Al coexistir, las llamadas internas
--  (registrar_venta, registrar_compra) fallaban con
--  "function public.registrar_movimiento(...) is not unique" y
--  el POS no podia confirmar ventas.
--
--  Se eliminan las firmas viejas y queda la de 015 (9 parametros,
--  con almacen). Idempotente. Aplicada en produccion 2026-12-06.
-- ============================================================

drop function if exists public.registrar_movimiento(uuid, text, integer, numeric, text, uuid);
drop function if exists public.registrar_movimiento(uuid, text, integer, numeric, text, uuid, text, text);
