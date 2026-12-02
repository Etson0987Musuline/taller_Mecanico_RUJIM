const supabase = require('../config/supabase');
const { randomUUID } = require('node:crypto');
const { filas } = require('../services/programa.service');

function fechaLima(fecha) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha);
}

const sumarDias = (fecha, dias) => new Date(Date.parse(`${fecha}T12:00:00-05:00`) + dias * 86400000).toISOString().slice(0, 10);

const getReportePeriodo = async (req, res) => {
  const periodo = req.query.periodo;
  if (!['semana', 'mes', 'dia', 'rango'].includes(periodo)) return res.status(400).json({ mensaje: 'Elige un período válido.' });
  try {
    const hoy = fechaLima(new Date());
    let desde;
    let fechaFinal;
    if (periodo === 'semana') {
      const dia = new Date(`${hoy}T12:00:00-05:00`).getUTCDay();
      desde = sumarDias(hoy, -(dia + 6) % 7);
      fechaFinal = sumarDias(desde, 6);
    } else {
      if (periodo === 'mes') {
        desde = `${hoy.slice(0, 7)}-01`;
        const proximoMes = new Date(`${desde}T12:00:00-05:00`);
        proximoMes.setUTCMonth(proximoMes.getUTCMonth() + 1);
        fechaFinal = sumarDias(proximoMes.toISOString().slice(0, 10), -1);
      } else {
        const validaFecha = valor => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(`${valor}T12:00:00Z`)) && new Date(`${valor}T12:00:00Z`).toISOString().slice(0, 10) === valor;
        desde = periodo === 'dia' ? req.query.fecha : req.query.desde;
        fechaFinal = periodo === 'dia' ? desde : req.query.hasta;
        if (!validaFecha(desde) || !validaFecha(fechaFinal)) return res.status(400).json({ mensaje: 'Selecciona fechas válidas para el reporte.' });
        if (desde > fechaFinal) return res.status(400).json({ mensaje: 'La fecha inicial no puede ser posterior a la fecha final.' });
        if (Date.parse(`${fechaFinal}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`) > 365 * 86400000) return res.status(400).json({ mensaje: 'El rango máximo del reporte es de un año.' });
      }
    }
    const desdeIso = `${desde}T00:00:00-05:00`;
    const hastaIso = `${sumarDias(fechaFinal, 1)}T00:00:00-05:00`;
    const [ventas, facturas, ordenes] = await Promise.all([
      filas(() => supabase.from('ventas').select('id,total,created_at').gte('created_at', desdeIso).lt('created_at', hastaIso).order('created_at')),
      filas(() => supabase.from('facturas').select('id,total,fecha_emision').gte('fecha_emision', desdeIso).lt('fecha_emision', hastaIso).order('fecha_emision')),
      filas(() => supabase.from('v_ordenes_resumen').select('id,codigo,placa,vehiculo,cliente,estado,fecha_ingreso').gte('fecha_ingreso', desdeIso).lt('fecha_ingreso', hastaIso).in('estado', ['listo', 'entregado']).order('fecha_ingreso', { ascending: false }))
    ]);
    const totalVentas = ventas.reduce((s, v) => s + (Number(v.total) || 0), 0);
    const totalTaller = facturas.reduce((s, f) => s + (Number(f.total) || 0), 0);
    const porDia = new Map();
    for (let fecha = desde; fecha <= fechaFinal; fecha = sumarDias(fecha, 1)) {
      porDia.set(fecha, { fecha, taller: 0, mostrador: 0 });
    }
    for (const d of [...ventas.map(v => ({ fecha: v.created_at, canal: 'mostrador', total: v.total })), ...facturas.map(f => ({ fecha: f.fecha_emision, canal: 'taller', total: f.total }))]) {
      const dia = fechaLima(new Date(d.fecha));
      const item = porDia.get(dia) || { fecha: dia, taller: 0, mostrador: 0 };
      item[d.canal] += Number(d.total) || 0;
      porDia.set(dia, item);
    }
    return res.json({
      periodo, desde, hasta: fechaFinal,
      ventas: { taller: Math.round(totalTaller * 100) / 100, mostrador: Math.round(totalVentas * 100) / 100, total: Math.round((totalTaller + totalVentas) * 100) / 100, transacciones: facturas.length + ventas.length },
      vehiculos: ordenes,
      totalVehiculos: new Set(ordenes.map(o => o.placa || o.id)).size,
      porDia: Array.from(porDia.values()).sort((a,b) => a.fecha.localeCompare(b.fecha))
    });
  } catch (error) {
    console.error('Error al generar reporte del dashboard:', error);
    return res.status(500).json({ mensaje: 'No se pudo generar el reporte del período.' });
  }
};

const getOrdenes = async (req, res) => {
  try {
    let query = supabase.from('v_ordenes_resumen').select('*');
    if(req.usuario.rol==='mecanico') {
      const {data:asignadas,error:ae}=await supabase.from('ordenes_trabajo').select('id').eq('mecanico_id',req.usuario.id);
      if(ae)throw ae;query=query.in('id',asignadas.length?asignadas.map(o=>o.id):[-1]);
    }
    const { data, error } = await query
      .order('fecha_ingreso', { ascending: false });

    if (error) throw error;
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al obtener órdenes' });
  }
};

const getOrdenById = async (req, res) => {
  try {
    const { data: ordenes, error: oErr } = await supabase
      .from('ordenes_trabajo')
      .select(`
        *,
        vehiculos!inner (
          placa, marca, modelo,
          clientes!inner (
            nombre, apellido, telefono
          )
        ),
        usuarios (
          nombre
        )
      `)
      .eq('id', req.params.id)
      .limit(1);

    if (oErr) throw oErr;
    if (!ordenes || ordenes.length === 0) {
      return res.status(404).json({ mensaje: 'Orden no encontrada' });
    }

    const raw = ordenes[0];
    const c = raw.vehiculos?.clientes;
    const v = raw.vehiculos;

    const orden = {
      ...raw,
      cliente: c ? `${c.nombre} ${c.apellido}`.trim() : '',
      telefono: c?.telefono || '',
      vehiculo: v ? `${v.marca} ${v.modelo}`.trim() : '',
      placa: v?.placa || '',
      mecanico: raw.usuarios ? raw.usuarios.nombre : null
    };

    // Servicios
    const { data: osRows } = await supabase
      .from('orden_servicios')
      .select('*, servicios(nombre)')
      .eq('orden_id', req.params.id);

    const servicios = (osRows || []).map(os => ({
      ...os,
      servicio_nombre: os.servicios?.nombre || 'Servicio'
    }));

    // Repuestos
    const { data: orRows } = await supabase
      .from('orden_repuestos')
      .select('*, repuestos(nombre, codigo)')
      .eq('orden_id', req.params.id);

    const repuestos = (orRows || []).map(orep => ({
      ...orep,
      repuesto_nombre: orep.repuestos?.nombre || orep.repuesto_nombre || 'Producto eliminado',
      codigo: orep.repuestos?.codigo || ''
    }));

    // Seguimiento
    const { data: segRows } = await supabase
      .from('seguimiento')
      .select('*, usuarios(nombre)')
      .eq('orden_id', req.params.id)
      .order('fecha', { ascending: true });

    const seguimiento = (segRows || []).map(seg => ({
      ...seg,
      usuario_nombre: seg.usuarios ? seg.usuarios.nombre : null
    }));

    const totalServicios = servicios.reduce((a, s) => a + parseFloat(s.precio || 0), 0);
    const totalRepuestos = repuestos.reduce((a, r) => a + (parseFloat(r.precio_unitario || 0) * (Number(r.cantidad) || 1)), 0);
    const manoObra       = parseFloat(orden.mano_obra) || 0;
    const subtotal       = totalServicios + totalRepuestos + manoObra;
    const igv            = parseFloat((subtotal * 0.18).toFixed(2));
    const total          = parseFloat((subtotal + igv).toFixed(2));

    res.json({
      ...orden,
      servicios,
      repuestos,
      seguimiento,
      totalServicios,
      totalRepuestos,
      subtotal,
      igv,
      total
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al obtener orden' });
  }
};

const createOrden = async (req, res) => {
  if(req.usuario.rol==='mecanico') {
    const {data,error}=await supabase.from('ordenes_trabajo').select('id').eq('vehiculo_id',req.body.vehiculo_id).eq('mecanico_id',req.usuario.id).limit(1);
    if(error)return res.status(503).json({mensaje:'No se pudo verificar la asignación.'});
    if(!data.length)return res.status(403).json({mensaje:'El administrador debe asignarte este vehículo.'});
    req.body.mecanico_id=req.usuario.id;
  }
  const { vehiculo_id, mecanico_id, descripcion_problema, fecha_estimada, km_actual, mano_obra } = req.body;
  if (!vehiculo_id || !descripcion_problema) {
    return res.status(400).json({ mensaje: 'vehiculo_id y descripcion_problema son requeridos' });
  }

  try {
    // No reutiliza números tras borrar órdenes ni depende de un conteo concurrente.
    const codigo = `OT-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;

    const { data: newOrden, error } = await supabase
      .from('ordenes_trabajo')
      .insert([{
        codigo,
        vehiculo_id,
        mecanico_id: mecanico_id || null,
        descripcion_problema,
        fecha_estimada: fecha_estimada || null,
        km_actual: km_actual ? Number(km_actual) : null,
        mano_obra: Number(mano_obra) || 0,
        estado: 'recibido'
      }])
      .select('id')
      .single();

    if (error) throw error;

    await supabase.from('seguimiento').insert([{
      orden_id: newOrden.id,
      usuario_id: req.usuario?.id || null,
      estado: 'recibido',
      comentario: 'Vehículo recibido en el taller'
    }]);

    res.status(201).json({ mensaje: 'Orden creada', id: newOrden.id, codigo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al crear orden' });
  }
};

const updateEstado = async (req, res) => {
  const { estado, comentario } = req.body;
  const estadosValidos = ['recibido','diagnostico','en_reparacion','espera_repuestos','listo','entregado','cancelado'];
  if (!estadosValidos.includes(estado)) {
    return res.status(400).json({ mensaje: 'Estado no válido' });
  }

  try {
    const updatePayload = { estado, updated_at: new Date().toISOString() };
    if (estado === 'entregado') {
      updatePayload.fecha_entrega = new Date().toISOString();
    }

    const { error: updErr } = await supabase
      .from('ordenes_trabajo')
      .update(updatePayload)
      .eq('id', req.params.id);

    if (updErr) throw updErr;

    await supabase.from('seguimiento').insert([{
      orden_id: req.params.id,
      usuario_id: req.usuario?.id || null,
      estado,
      comentario: comentario || ''
    }]);

    res.json({ mensaje: 'Estado actualizado' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al actualizar estado' });
  }
};

const agregarServicio = async (req, res) => {
  const { servicio_id, precio, observacion } = req.body;
  if(!Number.isFinite(Number(precio))||Number(precio)<0)return res.status(400).json({mensaje:'Precio no válido.'});
  if (!servicio_id) return res.status(400).json({ mensaje: 'servicio_id es requerido' });

  try {
    const { error } = await supabase
      .from('orden_servicios')
      .insert([{
        orden_id: req.params.id,
        servicio_id,
        precio: Number(precio) || 0,
        observacion: observacion || ''
      }]);

    if (error) throw error;
    res.status(201).json({ mensaje: 'Servicio agregado' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al agregar servicio' });
  }
};

const eliminarServicio = async (req, res) => {
  try {
    const { error } = await supabase
      .from('orden_servicios')
      .delete()
      .eq('id', req.params.osId).eq('orden_id',req.params.id);

    if (error) throw error;
    res.json({ mensaje: 'Servicio eliminado' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al eliminar servicio' });
  }
};

const agregarRepuesto = async (req,res) => {
  const cantidad=Number(req.body.cantidad),precio=Number(req.body.precio_unitario),repuesto=Number(req.body.repuesto_id);
  if(!Number.isSafeInteger(cantidad)||cantidad<1||cantidad>10000||!Number.isFinite(precio)||precio<0||precio>1000000||!Number.isSafeInteger(repuesto)||repuesto<1)return res.status(400).json({mensaje:'Revisa el repuesto, la cantidad y el precio.'});
  const {error}=await supabase.rpc('modificar_repuesto_orden_ubicado',{p_orden:Number(req.params.id),p_usuario:req.usuario.id,p_repuesto:repuesto,p_detalle:null,p_cantidad:cantidad,p_precio:precio,p_ubicacion:req.body.ubicacion_salida || null});
  if(error)return res.status(error.code==='P0001'?409:503).json({mensaje:error.code==='P0001'?error.message:'No se pudo agregar el repuesto.'});
  res.status(201).json({mensaje:'Repuesto agregado.'});
};
const eliminarRepuesto = async (req,res) => {
  const detalle=Number(req.params.orId);if(!Number.isSafeInteger(detalle)||detalle<1)return res.status(400).json({mensaje:'Detalle no válido.'});
  const {error}=await supabase.rpc('modificar_repuesto_orden_ubicado',{p_orden:Number(req.params.id),p_usuario:req.usuario.id,p_repuesto:null,p_detalle:detalle,p_cantidad:null,p_precio:null,p_ubicacion:null});
  if(error)return res.status(error.code==='P0001'?409:503).json({mensaje:error.code==='P0001'?error.message:'No se pudo eliminar el repuesto.'});
  res.json({mensaje:'Repuesto eliminado y stock repuesto.'});
};

const updateManoObra = async (req, res) => {
  const { mano_obra } = req.body;
  if(!Number.isFinite(Number(mano_obra))||Number(mano_obra)<0)return res.status(400).json({mensaje:'Importe de mano de obra no válido.'});
  try {
    const { error } = await supabase
      .from('ordenes_trabajo')
      .update({ mano_obra: Number(mano_obra) || 0, updated_at: new Date().toISOString() })
      .eq('id', req.params.id);

    if (error) throw error;
    res.json({ mensaje: 'Mano de obra actualizada' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al actualizar mano de obra' });
  }
};

const getEstadisticas = async (req, res) => {
  try {
    const now = new Date();

    // Rango de fechas
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).toISOString();
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).toISOString();
    const sieteDiasAtras = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0).toISOString();

    // Consultas paralelas a Supabase
    const [
      { data: ordenesData },
      { count: totalClientes },
      { count: totalVehiculos },
      { count: totalStockBajo },
      { data: facturasMes },
      { data: facturasHoy },
      { data: ventasMes },
      { data: ventasHoy },
      { data: pagosMes },
      { data: repuestosData },
      { data: ultimasOrdenes },
      { data: ultimasVentas },
      { data: facturasSieteDias },
      { data: ventasSieteDias }
    ] = await Promise.all([
      supabase.from('ordenes_trabajo').select('estado'),
      supabase.from('clientes').select('*', { count: 'exact', head: true }),
      supabase.from('vehiculos').select('*', { count: 'exact', head: true }),
      supabase.from('v_stock_bajo').select('*', { count: 'exact', head: true }),
      supabase.from('facturas').select('id, total, fecha_emision').gte('fecha_emision', startOfMonth).lte('fecha_emision', endOfMonth),
      supabase.from('facturas').select('id, total, fecha_emision').gte('fecha_emision', startOfToday).lte('fecha_emision', endOfToday),
      supabase.from('ventas').select('id, numero, total, metodo_pago, created_at').gte('created_at', startOfMonth).lte('created_at', endOfMonth),
      supabase.from('ventas').select('id, numero, total, metodo_pago, created_at').gte('created_at', startOfToday).lte('created_at', endOfToday),
      supabase.from('pagos').select('monto, metodo, fecha_pago').gte('fecha_pago', startOfMonth).lte('fecha_pago', endOfMonth),
      supabase.from('repuestos').select('id, codigo, nombre, categoria, stock, stock_minimo, precio_compra, precio_venta, precio_mayor, moneda').eq('activo', true),
      supabase.from('v_ordenes_resumen').select('*').order('fecha_ingreso', { ascending: false }).limit(6),
      supabase.from('ventas').select('id, numero, cliente_nombre, total, metodo_pago, created_at').order('created_at', { ascending: false }).limit(6),
      supabase.from('facturas').select('total, fecha_emision').gte('fecha_emision', sieteDiasAtras),
      supabase.from('ventas').select('total, created_at').gte('created_at', sieteDiasAtras)
    ]);

    // Resumen de órdenes
    const ordenesList = ordenesData || [];
    const ordenes = {
      total: ordenesList.length,
      recibido: ordenesList.filter(o => o.estado === 'recibido').length,
      diagnostico: ordenesList.filter(o => o.estado === 'diagnostico').length,
      en_reparacion: ordenesList.filter(o => o.estado === 'en_reparacion').length,
      espera_repuestos: ordenesList.filter(o => o.estado === 'espera_repuestos').length,
      listo: ordenesList.filter(o => o.estado === 'listo').length,
      entregado: ordenesList.filter(o => o.estado === 'entregado').length,
      cancelado: ordenesList.filter(o => o.estado === 'cancelado').length,
      en_proceso: ordenesList.filter(o => ['recibido', 'diagnostico', 'en_reparacion', 'espera_repuestos'].includes(o.estado)).length
    };

    // Venta Diaria (Taller + Mostrador)
    const tallerHoy = (facturasHoy || []).reduce((acc, f) => acc + (parseFloat(f.total) || 0), 0);
    const mostradorHoy = (ventasHoy || []).reduce((acc, v) => acc + (parseFloat(v.total) || 0), 0);
    const totalHoy = tallerHoy + mostradorHoy;
    const cantHoy = (facturasHoy || []).length + (ventasHoy || []).length;
    const ventaDiaria = {
      total: Math.round(totalHoy * 100) / 100,
      taller: Math.round(tallerHoy * 100) / 100,
      mostrador: Math.round(mostradorHoy * 100) / 100,
      cantidad: cantHoy,
      cantTaller: (facturasHoy || []).length,
      cantMostrador: (ventasHoy || []).length
    };

    // Venta Mensual (Taller + Mostrador)
    const tallerMes = (facturasMes || []).reduce((acc, f) => acc + (parseFloat(f.total) || 0), 0);
    const mostradorMes = (ventasMes || []).reduce((acc, v) => acc + (parseFloat(v.total) || 0), 0);
    const totalMes = tallerMes + mostradorMes;
    const cantMes = (facturasMes || []).length + (ventasMes || []).length;
    const ventaMensual = {
      total: Math.round(totalMes * 100) / 100,
      taller: Math.round(tallerMes * 100) / 100,
      mostrador: Math.round(mostradorMes * 100) / 100,
      cantidad: cantMes,
      cantTaller: (facturasMes || []).length,
      cantMostrador: (ventasMes || []).length,
      ticketPromedio: cantMes > 0 ? Math.round((totalMes / cantMes) * 100) / 100 : 0
    };

    // Inventario y Precios de Productos
    const repuestos = repuestosData || [];
    let valorInventarioVenta = 0;
    let valorInventarioCosto = 0;
    let sinStockCount = 0;
    let criticoCount = 0;

    for (const r of repuestos) {
      const s = r.stock || 0;
      const pv = parseFloat(r.precio_venta) || 0;
      const pc = parseFloat(r.precio_compra) || 0;
      if (s <= 0) {
        sinStockCount++;
      } else {
        valorInventarioVenta += s * pv;
        valorInventarioCosto += s * pc;
        if (s <= (r.stock_minimo || 5)) {
          criticoCount++;
        }
      }
    }

    const inventario = {
      totalProductos: repuestos.length,
      valorInventarioVenta: Math.round(valorInventarioVenta * 100) / 100,
      valorInventarioCosto: Math.round(valorInventarioCosto * 100) / 100,
      margenPotencial: Math.round((valorInventarioVenta - valorInventarioCosto) * 100) / 100,
      sinStock: sinStockCount,
      critico: criticoCount,
      conStock: repuestos.length - sinStockCount
    };

    // Métodos de pago (Mes)
    const metodosPago = { efectivo: 0, yape: 0, plin: 0, tarjeta: 0, transferencia: 0 };
    for (const v of (ventasMes || [])) {
      const m = (v.metodo_pago || 'efectivo').toLowerCase();
      if (metodosPago[m] !== undefined) {
        metodosPago[m] += parseFloat(v.total) || 0;
      } else {
        metodosPago.efectivo += parseFloat(v.total) || 0;
      }
    }
    for (const p of (pagosMes || [])) {
      const m = (p.metodo || 'efectivo').toLowerCase();
      if (metodosPago[m] !== undefined) {
        metodosPago[m] += parseFloat(p.monto) || 0;
      } else {
        metodosPago.efectivo += parseFloat(p.monto) || 0;
      }
    }
    // Redondear métodos
    Object.keys(metodosPago).forEach(k => {
      metodosPago[k] = Math.round(metodosPago[k] * 100) / 100;
    });

    // Gráfico de los últimos 7 días
    const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const ultimos7Dias = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      const label = i === 0 ? 'Hoy' : `${diasSemana[d.getDay()]} ${d.getDate()}`;

      const tD = (facturasSieteDias || [])
        .filter(f => (f.fecha_emision || '').startsWith(dayStr))
        .reduce((acc, f) => acc + (parseFloat(f.total) || 0), 0);

      const mD = (ventasSieteDias || [])
        .filter(v => (v.created_at || '').startsWith(dayStr))
        .reduce((acc, v) => acc + (parseFloat(v.total) || 0), 0);

      ultimos7Dias.push({
        fecha: dayStr,
        label,
        taller: Math.round(tD * 100) / 100,
        mostrador: Math.round(mD * 100) / 100,
        total: Math.round((tD + mD) * 100) / 100
      });
    }

    res.json({
      ordenes,
      clientes: totalClientes || 0,
      vehiculos: totalVehiculos || 0,
      stockBajo: totalStockBajo || 0,
      ingresosMes: totalMes, // Retrocompatible
      ventaDiaria,
      ventaMensual,
      inventario,
      metodosPago,
      ultimos7Dias,
      ultimasOrdenes: ultimasOrdenes || [],
      ultimasVentas: ultimasVentas || []
    });
  } catch (err) {
    console.error('Error al obtener estadísticas del dashboard:', err);
    res.status(500).json({ mensaje: 'Error al obtener estadísticas' });
  }
};

const eliminarOrden = async (req, res) => {
  try {
    const { error } = await supabase
      .from('ordenes_trabajo')
      .delete()
      .eq('id', req.params.id);

    if (error) throw error;
    res.json({ mensaje: 'Orden eliminada correctamente' });
  } catch (err) {
    console.error('Error al eliminar orden:', err);
    res.status(500).json({ mensaje: 'Error al eliminar orden', detalle: err.message });
  }
};

const updateOrden = async (req, res) => {
  const { mecanico_id, descripcion_problema, fecha_estimada, km_actual, mano_obra, observaciones } = req.body;
  try {
    const { error } = await supabase
      .from('ordenes_trabajo')
      .update({
        mecanico_id: mecanico_id || null,
        descripcion_problema,
        fecha_estimada: fecha_estimada || null,
        km_actual: km_actual ? Number(km_actual) : null,
        mano_obra: Number(mano_obra) || 0,
        observaciones: observaciones || '',
        updated_at: new Date().toISOString()
      })
      .eq('id', req.params.id);

    if (error) throw error;
    res.json({ mensaje: 'Orden actualizada' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ mensaje: 'Error al actualizar orden' });
  }
};

module.exports = {
  getOrdenes, getOrdenById, createOrden, updateEstado, getEstadisticas, getReportePeriodo,
  agregarServicio, eliminarServicio, agregarRepuesto, eliminarRepuesto,
  updateManoObra, eliminarOrden, updateOrden
};
