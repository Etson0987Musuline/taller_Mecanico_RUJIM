const db = require('../config/supabase');

const guardarUbicaciones = async (req, res) => {
  const id = Number(req.params.id);
  const { ubicaciones, anterior } = req.body;
  if (!Number.isSafeInteger(id) || id < 1 || !Array.isArray(ubicaciones) || ubicaciones.length > 100 || !Array.isArray(anterior))
    return res.status(400).json({ mensaje: 'Ubicaciones no válidas.' });
  const { data, error } = await db.rpc('guardar_ubicaciones_repuesto', {
    p_repuesto: id, p_usuario: req.usuario.id, p_ubicaciones: ubicaciones, p_anterior: anterior,
  });
  if (error) return res.status(error.code === 'P0001' ? 409 : 503).json({
    mensaje: error.code === 'P0001' ? error.message : 'No se pudieron guardar las ubicaciones. Comprueba que la actualización de la base de datos esté aplicada.',
  });
  res.json({ mensaje: 'Ubicaciones guardadas', ...data });
};
module.exports = { guardarUbicaciones };
