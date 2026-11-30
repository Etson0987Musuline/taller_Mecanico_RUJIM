import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
let db;
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const loc = (zona, estante, posicion, cantidad) => ({ zona, estante, posicion, cantidad });
const tienda = loc('tienda', 'A', '1', 3), almacen = loc('almacen', 'B', '2', 8);
before(async () => {
  db = new PGlite();
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
  for (const f of ['supabase_migration.sql', 'supabase_cotizaciones.sql', 'supabase_programa_taller.sql'])
    await db.exec(await readFile(new URL('../' + f, import.meta.url), 'utf8'));
  await db.exec(`INSERT INTO usuarios(id,nombre,email,rol,password_hash) VALUES(1,'Admin','a@test.invalid','admin','x'),(2,'Mecánico','m@test.invalid','mecanico','x');
    INSERT INTO clientes(id,nombre,apellido) VALUES(1,'Cliente','Prueba');
    INSERT INTO vehiculos(id,cliente_id,placa,marca,modelo) VALUES(1,1,'TEST01','Toyota','Yaris');
    INSERT INTO ordenes_trabajo(id,codigo,vehiculo_id,mecanico_id,descripcion_problema) VALUES(1,'TEST-1',1,2,'Prueba');
    INSERT INTO repuestos(id,nombre,stock,codigo_barra) VALUES(1,'Filtro',11,null),(2,'Con código',5,'1234567890123');
    SELECT setval('repuestos_id_seq',2);`);
  await db.exec(await readFile(new URL('../supabase_ubicaciones_repuestos.sql', import.meta.url), 'utf8'));
});
after(async () => { await db?.close(); });

test('asigna código estable a faltantes, conserva originales y ubica históricos como pendientes', async () => {
  let [r] = await query('select * from repuestos where id=1');
  assert.equal(r.codigo_barra, 'RJM-00000001');
  assert.deepEqual(r.ubicaciones_stock, [loc('sin_ubicar', '', '', 11)]);
  await query("update repuestos set codigo_barra='',nombre='Filtro nuevo' where id=1");
  assert.equal((await query('select codigo_barra from repuestos where id=1'))[0].codigo_barra, r.codigo_barra);
  assert.equal((await query('select codigo_barra from repuestos where id=2'))[0].codigo_barra, '1234567890123');
  await assert.rejects(query("insert into repuestos(nombre,codigo_barra) values('Duplicado','1234567890123')"), /ya pertenece/);
});

test('distribución conserva total y rechaza edición obsoleta, duplicados y mecánicos', async () => {
  const old = (await query('select ubicaciones_stock from repuestos where id=1'))[0].ubicaciones_stock;
  await query('select guardar_ubicaciones_repuesto(1,1,$1,$2)', [JSON.stringify([tienda, almacen]), JSON.stringify(old)]);
  assert.equal((await query('select stock from repuestos where id=1'))[0].stock, 11);
  await assert.rejects(query('select guardar_ubicaciones_repuesto(1,1,$1,$2)', [JSON.stringify([tienda]), JSON.stringify(old)]), /stock cambió/);
  await assert.rejects(query('select guardar_ubicaciones_repuesto(1,2,$1,$1)', [JSON.stringify([tienda, almacen])]), /Solo administrador/);
  await assert.rejects(query('select validar_ubicaciones_repuesto($1)', [JSON.stringify([tienda, tienda])]), /No repitas/);
});

test('orden consume la ubicación elegida y la devolución restaura esa misma ubicación', async () => {
  await query('select modificar_repuesto_orden_ubicado(1,2,1,null,2,50,$1)', [JSON.stringify(almacen)]);
  let [r] = await query('select stock,ubicaciones_stock from repuestos where id=1');
  assert.equal(r.stock,9); assert.equal(r.ubicaciones_stock[0].cantidad,3); assert.equal(r.ubicaciones_stock[1].cantidad,6);
  const [d] = await query('select id from orden_repuestos where orden_id=1');
  await query('select modificar_repuesto_orden_ubicado(1,2,null,$1,null,null,null)', [d.id]);
  [r] = await query('select stock,ubicaciones_stock from repuestos where id=1');
  assert.equal(r.stock,11); assert.equal(r.ubicaciones_stock[1].cantidad,8);
  await assert.rejects(query('select modificar_repuesto_orden_ubicado(1,2,1,null,4,50,$1)', [JSON.stringify(tienda)]), /Stock insuficiente/);
  await assert.rejects(query('select modificar_repuesto_orden_ubicado(1,2,1,null,1,50,null)'), /Selecciona/);
});

test('venta es atómica: revierte todo si una línea supera la cantidad de su ubicación', async () => {
  const item = (cantidad, ubicacion_salida) => ({ repuesto_id: 1, cantidad, precio_unitario: 10, descuento: 0, ubicacion_salida });
  const venta = { cliente_nombre: 'Prueba', metodo_pago: 'efectivo', items: [item(2,tienda),item(9,almacen)] };
  await assert.rejects(query('select registrar_venta_ubicada(1,$1)', [JSON.stringify(venta)]), /Stock insuficiente/);
  assert.equal((await query('select count(*)::int n from ventas'))[0].n,0);
  assert.equal((await query('select stock from repuestos where id=1'))[0].stock,11);
  venta.items=[item(2,tienda)];
  const [v] = await query('select registrar_venta_ubicada(1,$1) venta', [JSON.stringify(venta)]);
  assert.equal(v.venta.total,23.6);
  const [r] = await query('select stock,ubicaciones_stock from repuestos where id=1');
  assert.equal(r.stock,9); assert.equal(r.ubicaciones_stock[0].cantidad,1); assert.equal(r.ubicaciones_stock[1].cantidad,8);
});

test('entradas sin localización se marcan sin ubicar y nunca se descuenta de un estante implícitamente', async () => {
  await assert.rejects(query('update repuestos set stock=stock-1 where id=1'), /ubicación elegida/);
  await query('update repuestos set stock=stock+4 where id=1');
  const [r] = await query('select stock,ubicaciones_stock from repuestos where id=1');
  assert.equal(r.stock,13); assert.equal(r.ubicaciones_stock.find(u=>u.zona==='sin_ubicar').cantidad,4);
  await assert.rejects(query("update repuestos set ubicaciones_stock='[]' where id=1"), /suma por ubicación/);
});

test('migración se puede repetir y funciones de escritura no son públicas', async () => {
  await db.exec(await readFile(new URL('../supabase_ubicaciones_repuestos.sql', import.meta.url), 'utf8'));
  const [r] = await query("select has_function_privilege('anon','registrar_venta_ubicada(integer,jsonb)','EXECUTE') permitido");
  assert.equal(r.permitido,false);
  assert.equal((await query('select stock from repuestos where id=1'))[0].stock,13);
});

test('cotización aprobada conserva importes y consume el origen elegido al convertirse', async () => {
  const items = [{ tipo: 'repuesto', descripcion: 'Filtro', repuesto_id: 1, cantidad: 2, precio_unitario: 10 }];
  const [c] = await query("insert into cotizaciones(vehiculo_id,descripcion,items,subtotal,igv,total,estado,token,aprobado_por,respondido_at) values(1,'Prueba',$1,20,3.6,23.6,'aprobada','test','Cliente',now()) returning id", [JSON.stringify(items)]);
  await query("select setval('ordenes_trabajo_id_seq',(select max(id) from ordenes_trabajo))");
  await assert.rejects(query('select convertir_cotizacion_ubicada($1,1,$2)', [c.id, JSON.stringify({0:tienda})]), /Stock insuficiente/);
  assert.equal((await query('select estado from cotizaciones where id=$1',[c.id]))[0].estado,'aprobada');
  await query("select setval('ordenes_trabajo_id_seq',(select max(id) from ordenes_trabajo))");
  const [o] = await query('select convertir_cotizacion_ubicada($1,1,$2) orden', [c.id, JSON.stringify({0:almacen})]);
  const [d] = await query('select cantidad,precio_unitario,ubicacion_salida from orden_repuestos where orden_id=$1',[o.orden.id]);
  assert.equal(d.cantidad,2); assert.equal(Number(d.precio_unitario),10); assert.equal(d.ubicacion_salida.zona,'almacen');
  const again=await query('select convertir_cotizacion_ubicada($1,1,$2) orden',[c.id,JSON.stringify({0:almacen})]);
  assert.equal(again[0].orden.id,o.orden.id);
  assert.equal((await query('select stock from repuestos where id=1'))[0].stock,11);
});
