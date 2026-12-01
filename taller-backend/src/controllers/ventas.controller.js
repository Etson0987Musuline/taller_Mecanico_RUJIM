const supabase = require('../config/supabase');

const buscarPorCodigo = async (req, res) => {
  const codigo = String(req.params.codigo || '').trim();
  if (!codigo || codigo.length > 200) return res.status(400).json({ mensaje: 'Ingresa un código válido' });
  try {
    // Los códigos se comparan como valores, nunca como sintaxis de filtros.
    // Un código de barras tiene prioridad frente a un código interno coincidente.
    for (const campo of ['codigo_barra', 'codigo', 'codigo_original']) {
      const { data, error } = await supabase.from('repuestos').select('*').eq(campo, codigo).order('id').limit(2);
      if (error) throw error;
      if (data?.length > 1) return res.status(409).json({ mensaje: 'El código corresponde a varios productos. Selecciona el repuesto por nombre.' });
      if (data?.length) return res.json(data[0]);
    }
    return res.status(404).json({ mensaje: 'Producto no encontrado' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al buscar producto' });
  }
};

const getVentas = async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('ventas')
      .select('*, usuarios(nombre)')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const formatted = (data || []).map(v => ({
      ...v,
      vendedor: v.usuarios ? v.usuarios.nombre : null
    }));

    res.json(formatted);
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al obtener ventas' });
  }
};

const getVentaById = async (req, res) => {
  try {
    const { data: venta, error: vErr } = await supabase
      .from('ventas')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (vErr || !venta) return res.status(404).json({ mensaje: 'Venta no encontrada' });

    const { data: detalle, error: dErr } = await supabase
      .from('detalle_ventas')
      .select('*, repuestos(nombre, codigo_barra)')
      .eq('venta_id', req.params.id);

    if (dErr) throw dErr;

    const formattedDetalle = (detalle || []).map(dv => ({
      ...dv,
      producto: dv.producto_nombre || dv.repuestos?.nombre || 'Producto',
      codigo_barra: dv.producto_codigo || dv.repuestos?.codigo_barra || ''
    }));

    res.json({ ...venta, detalle: formattedDetalle });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al obtener venta' });
  }
};

const createVenta = async (req, res) => {
  if (!Array.isArray(req.body.items) || !req.body.items.length || req.body.items.length > 100)
    return res.status(400).json({ mensaje: 'El carrito debe contener entre 1 y 100 productos.' });
  const { data, error } = await supabase.rpc('registrar_venta_ubicada', { p_usuario: req.usuario.id, p_venta: req.body });
  if (error) return res.status(error.code === 'P0001' ? 409 : 503).json({ mensaje: error.code === 'P0001' ? error.message : 'No se pudo registrar la venta. Revisa cantidades y ubicaciones e inténtalo nuevamente.' });
  res.status(201).json(data);
};

module.exports = { getVentas, createVenta, getVentaById, buscarPorCodigo };
