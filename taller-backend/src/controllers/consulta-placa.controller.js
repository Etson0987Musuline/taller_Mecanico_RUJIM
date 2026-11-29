const db = require('../config/supabase');
const { normalizarPlaca, datosVehiculo, consultarProveedor } = require('../services/consulta-placa.service');

async function consultarPlaca(req, res) {
  const placa = normalizarPlaca(req.params.placa);
  if (!placa) return res.status(422).json({ mensaje: 'Ingresa una placa de 6 o 7 letras y números, por ejemplo ABC-123.' });
  try {
    // Solo metadatos técnicos; no trasladar identidad del propietario ni kilometraje.
    let query = db.from('vehiculos').select('id,placa,marca,modelo,color,tipo,anio,anio_modelo,n_motor,n_serie,vin,estado_vehiculo');
    if (req.usuario.rol === 'mecanico') query = query.in('id', req.vehiculosPermitidos?.length ? req.vehiculosPermitidos : [-1]);
    const { data, error } = await query.ilike('placa', placa.split('').join('%')).limit(10);
    if (error) return res.status(503).json({ mensaje: 'No se pudo consultar el registro del taller. Inténtalo nuevamente.' });
    const local = (data || []).find(v => normalizarPlaca(v.placa) === placa);
    if (local) return res.json({ placa, fuente: 'Registro del taller', registrado: true, vehiculo_id: local.id, datos: datosVehiculo(local) });
    return res.json(await consultarProveedor(placa));
  } catch (e) {
    return res.status(e.status || 502).json({ mensaje: e.status ? e.message : 'No se pudo consultar esta placa.', ...(e.codigo ? { codigo: e.codigo } : {}) });
  }
}
module.exports = { consultarPlaca };
