const supabase = require('../config/supabase');
function consulta(req){let q=supabase.from('v_consulta_cliente').select('*');return req.placasPermitidas?q.in('placa',req.placasPermitidas):q;}

const consultarPorNombre = async (req, res) => {
  try {
    const { data, error } = await consulta(req)
      .ilike('cliente', `%${req.params.nombre}%`);

    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ mensaje: 'No se encontraron órdenes para ese cliente' });
    }
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al consultar' });
  }
};

const consultarPorDni = async (req, res) => {
  try {
    const { data, error } = await consulta(req)
      .eq('dni', req.params.dni);

    if (error) throw error;
    if (!data || data.length === 0) {
      return res.status(404).json({ mensaje: 'No se encontraron órdenes para ese DNI' });
    }
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al consultar' });
  }
};

// La comparación conserva letras y números y tolera separadores de presentación.
function placaNormalizada(value) {
  const raw = String(value || '').trim().toUpperCase();
  if (!/^[A-Z0-9\s.‐‑‒–—―−-]+$/.test(raw)) return null;
  const placa = raw.replace(/[\s.‐‑‒–—―−-]/g, '');
  return /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,7}$/.test(placa) ? placa : null;
}

const consultarPorPlaca = async (req, res) => {
  const placa = placaNormalizada(req.params.placa);
  if (!placa) return res.status(400).json({ mensaje: 'Ingresa una placa válida de 6 o 7 caracteres.' });
  try {
    // La consulta base restringe las placas al propietario o personal autorizado.
    const { data, error } = await consulta(req).ilike('placa', '%' + placa.split('').join('%') + '%');
    if (error) throw error;
    const coincidencias = (data || []).filter(fila => placaNormalizada(fila.placa) === placa);
    if (!coincidencias.length) return res.status(404).json({ mensaje: 'No se encontraron órdenes para esa placa.' });
    res.json(coincidencias);
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'No se pudo consultar la placa.' });
  }
};

module.exports = { consultarPorNombre, consultarPorDni, consultarPorPlaca };
