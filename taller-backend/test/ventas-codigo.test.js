const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = {};
const dbPath = require.resolve('../src/config/supabase');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
const { buscarPorCodigo } = require('../src/controllers/ventas.controller');
const respuesta = () => ({ status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } });
function consulta(resolver) {
  db.from = () => ({ select() { return this; }, eq(campo, valor) { this.campo = campo; this.valor = valor; return this; }, order() { return this; }, async limit() { return { data: resolver(this.campo, this.valor) }; } });
}
test('un lector busca primero el código de barras aunque coincida con otro código interno', async () => {
  const campos = [];
  consulta(campo => { campos.push(campo); return [{ id: campo === 'codigo_barra' ? 1 : 2 }]; });
  const res = respuesta(); await buscarPorCodigo({ params: { codigo: ' RJM-001 ' } }, res);
  assert.equal(res.body.id, 1); assert.deepEqual(campos, ['codigo_barra']);
});
test('trata comas, paréntesis y comillas del código como valores literales', async () => {
  const codigo = 'AB,"C).codigo.neq.null';
  consulta((campo, valor) => { assert.equal(valor, codigo); return campo === 'codigo_original' ? [{ id: 3 }] : []; });
  const res = respuesta(); await buscarPorCodigo({ params: { codigo } }, res);
  assert.equal(res.body.id, 3);
});
test('no elige arbitrariamente cuando un código identifica varios repuestos', async () => {
  consulta(() => [{ id: 1 }, { id: 2 }]);
  const res = respuesta(); await buscarPorCodigo({ params: { codigo: 'REPETIDO' } }, res);
  assert.equal(res.statusCode, 409);
});
test('informa si no existe el código y rechaza valores vacíos', async () => {
  consulta(() => []);
  const res = respuesta(); await buscarPorCodigo({ params: { codigo: 'INEXISTENTE' } }, res);
  assert.equal(res.statusCode, 404);
  db.from = () => assert.fail('No debe consultar un código vacío');
  const vacio = respuesta(); await buscarPorCodigo({ params: { codigo: '  ' } }, vacio);
  assert.equal(vacio.statusCode, 400);
});
