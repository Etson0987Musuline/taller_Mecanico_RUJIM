const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { guardarImagen } = require('../src/services/imagen-repuesto.service');
const db = {};
const dbPath = require.resolve('../src/config/supabase');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { createRepuesto, updateRepuesto } = require('../src/controllers/repuestos.controller');
const respuesta = () => ({ status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } });
const png = () => sharp({ create: { width: 1000, height: 600, channels: 3, background: 'white' } }).png().toBuffer();

function almacenamiento(error = null) {
  const subidas = [], borradas = [];
  db.storage = { from(nombre) {
    assert.equal(nombre, 'fotos-repuestos');
    return {
      async upload(archivo, contenido, opciones) { subidas.push({ archivo, contenido, opciones }); return { error }; },
      getPublicUrl(archivo) { return { data: { publicUrl: `https://test.supabase.co/storage/v1/object/public/fotos-repuestos/${archivo}` } }; },
      async remove(archivos) { borradas.push(...archivos); return { error: null }; }
    };
  } };
  return { subidas, borradas };
}

test('convierte la imagen en memoria y guarda WebP persistente con nombre único', async () => {
  const { subidas } = almacenamiento();
  const buffer = await png();
  const primera = await guardarImagen(buffer, db);
  const segunda = await guardarImagen(buffer, db);
  assert.notEqual(primera.archivo, segunda.archivo);
  assert.match(primera.url, /\/fotos-repuestos\/productos\/.*\.webp$/);
  const metadata = await sharp(subidas[0].contenido).metadata();
  assert.equal(metadata.format, 'webp'); assert.equal(metadata.width, 900);
  assert.deepEqual(subidas[0].opciones, { contentType: 'image/webp', upsert: false });
});

test('rechaza archivos corruptos o SVG aunque se anuncien como imagen', async () => {
  const { subidas } = almacenamiento();
  for (const buffer of [Buffer.from('no soy una foto'), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>')]) {
    await assert.rejects(guardarImagen(buffer, db), e => e.status === 400);
  }
  assert.equal(subidas.length, 0);
});

test('una caída del almacenamiento devuelve un error claro y no crea el producto', async () => {
  almacenamiento({ message: 'Storage unavailable' });
  db.from = () => assert.fail('No debe escribir el producto');
  const res = respuesta();
  await createRepuesto({ body: { nombre: 'Filtro' }, file: { buffer: await png() } }, res);
  assert.equal(res.statusCode, 503);
  assert.match(res.body.mensaje, /guardar la foto/);
});

test('si falla la inserción, limpia solo la foto nueva y conserva el stock mínimo cero', async () => {
  const { subidas, borradas } = almacenamiento();
  db.from = () => ({ insert(filas) {
    assert.equal(filas[0].stock_minimo, 0);
    assert.match(filas[0].imagen, /^https:/);
    return { select: () => ({ single: async () => ({ error: { code: 'P0001', message: 'Código repetido' } }) }) };
  } });
  const res = respuesta();
  await createRepuesto({ body: { nombre: 'Filtro', stock_minimo: '0' }, file: { buffer: await png() } }, res);
  assert.equal(res.statusCode, 409);
  assert.deepEqual(borradas, [subidas[0].archivo]);
});

test('editar sin foto conserva la imagen y el stock actuales sin confiar en el formulario', async () => {
  almacenamiento();
  let cambio;
  db.from = () => ({
    select() { return { eq: () => ({ maybeSingle: async () => ({ data: { id: 4 } }) }) }; },
    update(payload) { cambio = payload; return { eq: async () => ({ error: null }) }; }
  });
  const res = respuesta();
  await updateRepuesto({ params: { id: '4' }, body: { nombre: 'Filtro', stock: 999, imagen_actual: 'https://ajeno.test/foto' } }, res);
  assert.equal(res.body.mensaje, 'Repuesto actualizado');
  assert.equal(Object.hasOwn(cambio, 'imagen'), false);
  assert.equal(Object.hasOwn(cambio, 'stock'), false);
});

test('no anuncia una actualización exitosa si el repuesto ya fue eliminado', async () => {
  const { subidas } = almacenamiento();
  db.from = () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) });
  const res = respuesta();
  await updateRepuesto({ params: { id: '4' }, body: { nombre: 'Filtro' }, file: { buffer: await png() } }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(subidas.length, 0);
});

test('rechaza precios negativos, cantidades fraccionarias y nombres vacíos antes de escribir', async () => {
  db.from = () => assert.fail('Datos inválidos no deben llegar a la base');
  for (const cambios of [{ precio_venta: -1 }, { precio_compra: '12abc' }, { stock: 1.5 }, { stock_minimo: -1 }, { nombre: ' ' }, { cantidad_mayor: 2.5 }]) {
    const res = respuesta();
    await createRepuesto({ body: { nombre: 'Filtro', ...cambios } }, res);
    assert.equal(res.statusCode, 400);
  }
});
