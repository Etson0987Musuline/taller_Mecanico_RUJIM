const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizarPlaca, consultarProveedor, datosVehiculo } = require('../src/services/consulta-placa.service');

test('normaliza placas y rechaza caracteres extraños', () => {
  assert.equal(normalizarPlaca(' abc-123 '), 'ABC123');
  assert.equal(normalizarPlaca('1234-AB'), '1234AB');
  for (const p of ['', '123456', 'AAAAAA', 'ABC/123', 'AB12', 'AB123456', 'ABC%123']) assert.equal(normalizarPlaca(p), null);
});
test('solo devuelve datos técnicos y años válidos', () => {
  assert.deepEqual(datosVehiculo({ marca: 'Toyota', modelo: 'Yaris', anio: 0, anio_modelo: '2020', cliente_id: 3, propietario_registral: 'Privado', km_ingreso: 5000 }), { marca: 'Toyota', modelo: 'Yaris', anio_modelo: 2020 });
});
test('sin proveedor configurado no hace llamadas ni inventa datos', async () => {
  await assert.rejects(consultarProveedor('ABC123', { token: '', fetcher: () => assert.fail() }), e => e.status === 503 && e.codigo === 'CONSULTA_NO_CONFIGURADA');
});
test('mapea el contrato documentado del proveedor sin asumir año o propietario', async () => {
  const result = await consultarProveedor('ABC123', { token: 'test-token', fetcher: async (url, opts) => {
    assert.equal(url, 'https://api.consultasperu.com/api/v1/query/vehicle-plate');
    assert.deepEqual(JSON.parse(opts.body), { token: 'test-token', plate: 'ABC123' });
    return { ok: true, status: 200, json: async () => ({ success: true, data: { plate: 'ABC123', brand: 'TOYOTA', model: 'YARIS', color: 'ROJO', motor: 'M123', serie: 'S123', vin: 'V123' } }) };
  }});
  assert.equal(result.datos.marca, 'TOYOTA'); assert.equal(result.datos.n_motor, 'M123');
  assert.equal(result.datos.anio, undefined); assert.equal(result.registrado, false);
});
test('distingue errores de proveedor y no acepta otra placa', async () => {
  for (const [status, expected] of [[401,503],[403,503],[404,404],[429,429],[500,502]]) {
    await assert.rejects(consultarProveedor('ABC123', { token: 'test', fetcher: async () => ({ status, ok: false }) }), e => e.status === expected);
  }
  await assert.rejects(consultarProveedor('ABC123', { token: 'test', fetcher: async () => { throw Object.assign(new Error(), { name: 'TimeoutError' }); } }), e => e.status === 504);
  for (const data of [{}, { plate: 'XYZ123', brand: 'TOYOTA' }, { plate: 'ABC123' }]) {
    await assert.rejects(consultarProveedor('ABC123', { token: 'test', fetcher: async () => ({ ok: true, status: 200, json: async () => ({ success: true, data }) }) }), e => e.status === 502);
  }
});

const dbPath = require.resolve('../src/config/supabase');
const db = {};
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { consultarPlaca } = require('../src/controllers/consulta-placa.controller');
const res = () => ({ status(n) { this.statusCode = n; return this; }, json(value) { this.body = value; return this; } });
test('reutiliza datos locales y limita el acceso del mecánico', async () => {
  let ids;
  db.from = () => ({ select() { return this; }, in(k,v) { ids=v; return this; }, ilike() { return this; }, async limit() { return { data: [{ id: 2, placa: 'ABC-123', marca: 'KIA', modelo: 'RIO', cliente_id: 1, km_ingreso: 500, propietario_registral: 'Privado' }] }; } });
  const r = res();
  await consultarPlaca({ params: { placa: 'ABC123' }, usuario: { rol: 'mecanico' }, vehiculosPermitidos: [2] }, r);
  assert.deepEqual(ids, [2]); assert.equal(r.body.registrado, true); assert.equal(r.body.datos.marca, 'KIA');
  assert.equal(r.body.datos.cliente_id, undefined); assert.equal(r.body.datos.km_ingreso, undefined);
});
const { alcanceVehiculo } = require('../src/middlewares/alcance.middleware');
test('mecánico registra solo para clientes asignados y no obtiene permiso de edición o borrado', async () => {
  db.from = tabla => ({ select() { return this; }, async eq() { return { data: tabla === 'ordenes_trabajo' ? [{ vehiculo_id: 2 }] : [] }; }, async in(campo) { return { data: campo === 'cliente_id' ? [{ id: 2 }, { id: 3 }] : [{ cliente_id: 8 }] }; } });
  for (const [method, cliente_id, expected] of [['POST',8,200],['POST',9,403],['PUT',8,403],['DELETE',8,403]]) {
    const r = res(); let passed = false;
    await alcanceVehiculo({ usuario: { rol: 'mecanico', id: 7 }, originalUrl: '/api/vehiculos', method, body: { cliente_id } }, r, () => passed=true);
    assert.equal(passed, expected === 200); if (!passed) assert.equal(r.statusCode, expected);
  }
});
test('cliente y anónimo no tienen acceso a fichas vehiculares internas', async () => {
  db.from = () => assert.fail();
  const r = res(); await alcanceVehiculo({ usuario: { rol: 'cliente' } }, r, () => assert.fail());
  assert.equal(r.statusCode, 403);
});
