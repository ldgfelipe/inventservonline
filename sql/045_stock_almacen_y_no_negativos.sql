-- ============================================================
--  Migracion 045: stock por almacen cuadrado y valores no negativos
--
--  Contexto (beta tester 2026-12-30): el stock inicial al crear un
--  producto solo se guardaba en productos.stock_actual y nunca entraba
--  a producto_almacen, asi que "Stock por almacen" no cuadraba con el
--  total. Ademas se aceptaban stock y precios negativos.
--
--  El codigo ya se corrigio (crear/editar/importar sincroniza el
--  almacen principal y valida negativos en servidor). Esta migracion
--  repara los datos existentes y deja la regla en la base.
--
--  ORDEN: aplicar DESPUES de desplegar el codigo corregido. Si se
--  aplica antes, el codigo viejo podria volver a descuadrar el stock
--  y los CHECK rechazarian negativos con un error crudo de Postgres.
--
--  Idempotente: se puede ejecutar varias veces sin romper nada.
-- ============================================================

-- 1. Limpiar negativos existentes (quedan en 0) -------------------
update public.productos
   set stock_actual  = greatest(stock_actual, 0),
       stock_minimo  = greatest(coalesce(stock_minimo, 0), 0),
       stock_maximo  = greatest(coalesce(stock_maximo, 0), 0),
       precio_compra = greatest(coalesce(precio_compra, 0), 0),
       precio_venta  = greatest(coalesce(precio_venta, 0), 0)
 where stock_actual < 0
    or coalesce(stock_minimo, 0) < 0
    or coalesce(stock_maximo, 0) < 0
    or coalesce(precio_compra, 0) < 0
    or coalesce(precio_venta, 0) < 0;

-- punto_reorden llego con la migracion 010; si la columna no existe,
-- este bloque no hace nada.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'productos'
      and column_name = 'punto_reorden'
  ) then
    execute 'update public.productos
                set punto_reorden = greatest(coalesce(punto_reorden, 0), 0)
              where coalesce(punto_reorden, 0) < 0';
  end if;
end $$;

update public.producto_almacen
   set cantidad = 0
 where cantidad < 0;

-- 2. Cuadrar el desglose por almacen con el total ----------------
--    El almacen principal absorbe la diferencia:
--    principal = stock_actual - suma(otros almacenes), minimo 0.
--    Si una empresa no tiene almacen principal activo, se le crea.
insert into public.almacenes (empresa_id, nombre, principal, activo)
select e.id, 'Principal', true, true
  from public.empresas e
 where not exists (
   select 1 from public.almacenes a
    where a.empresa_id = e.id and a.principal = true and a.activo = true
 );

with principal as (
  -- Un solo principal por empresa: el mas antiguo.
  select distinct on (empresa_id) id, empresa_id
    from public.almacenes
   where principal = true and activo = true
   order by empresa_id, created_at asc
),
otros as (
  select pa.producto_id, sum(pa.cantidad) as cantidad
    from public.producto_almacen pa
    join principal pr on pr.empresa_id = pa.empresa_id
   where pa.almacen_id <> pr.id
   group by pa.producto_id
)
insert into public.producto_almacen (empresa_id, producto_id, almacen_id, cantidad)
select p.empresa_id, p.id, pr.id,
       greatest(0, p.stock_actual - coalesce(o.cantidad, 0))
  from public.productos p
  join principal pr on pr.empresa_id = p.empresa_id
  left join otros o on o.producto_id = p.id
on conflict (producto_id, almacen_id)
do update set cantidad = excluded.cantidad, updated_at = now();

-- 3. Regla en la base: nada de negativos en productos ------------
do $$
declare
  campo text;
begin
  foreach campo in array array[
    'stock_actual', 'stock_minimo', 'stock_maximo',
    'precio_compra', 'precio_venta'
  ] loop
    if not exists (
      select 1 from pg_constraint
      where conname = 'productos_' || campo || '_no_negativo'
    ) then
      execute format(
        'alter table public.productos add constraint %I check (%I >= 0)',
        'productos_' || campo || '_no_negativo', campo
      );
    end if;
  end loop;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'productos'
      and column_name = 'punto_reorden'
  ) and not exists (
    select 1 from pg_constraint
    where conname = 'productos_punto_reorden_no_negativo'
  ) then
    execute 'alter table public.productos
               add constraint productos_punto_reorden_no_negativo
               check (punto_reorden >= 0)';
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'producto_almacen_cantidad_no_negativa'
  ) then
    execute 'alter table public.producto_almacen
               add constraint producto_almacen_cantidad_no_negativa
               check (cantidad >= 0)';
  end if;
end $$;

-- 4. Verificacion -------------------------------------------------
--    Debe devolver 0 filas: productos cuyo desglose no suma el total.
select p.empresa_id, p.id, p.nombre, p.stock_actual,
       coalesce(sum(pa.cantidad), 0) as suma_almacenes
  from public.productos p
  left join public.producto_almacen pa on pa.producto_id = p.id
 group by p.empresa_id, p.id, p.nombre, p.stock_actual
having p.stock_actual <> coalesce(sum(pa.cantidad), 0);
