const fallo = (status, mensaje, codigo) => Object.assign(new Error(mensaje), { status, codigo });

function normalizarPlaca(value) {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9 -]+$/.test(raw)) return null;
  const placa = raw.replace(/[ -]/g, '');
  return /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,7}$/.test(placa) ? placa : null;
}

// El proveedor puede devolver separadores tipográficos (por ejemplo, un guion
// largo) aunque la placa sea la misma. Solo se ignoran separadores visuales;
// las letras y números deben coincidir exactamente.
function normalizarPlacaProveedor(value) {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9\s.\-‐‑‒–—―−]+$/.test(raw)) return null;
  return normalizarPlaca(raw.replace(/[\s.\-‐‑‒–—―−]/g, ''));
}

const texto = value => typeof value === 'string' && value.trim() ? value.trim().slice(0, 100) : undefined;
function datosVehiculo(data) {
  const result = {};
  for (const field of ['marca', 'modelo', 'color', 'tipo', 'n_motor', 'n_serie', 'vin', 'estado_vehiculo']) {
    const value = texto(data[field]);
    if (value) result[field] = value;
  }
  for (const field of ['anio', 'anio_modelo']) {
    const year = Number(data[field]);
    if (Number.isInteger(year) && year >= 1886 && year <= new Date().getFullYear() + 1) result[field] = year;
  }
  return result;
}

async function consultarProveedor(placa, { token = process.env.CONSULTAS_PERU_TOKEN, fetcher = fetch } = {}) {
  if (!token) throw fallo(503, 'Esta placa no está en los vehículos disponibles. La consulta de placas nuevas todavía no está habilitada; completa los datos manualmente.', 'CONSULTA_NO_CONFIGURADA');
  let response;
  try {
    response = await fetcher('https://api.consultasperu.com/api/v1/query/vehicle-plate', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ token, plate: placa }), signal: AbortSignal.timeout(8000),
    });
  } catch (e) {
    if (['TimeoutError', 'AbortError'].includes(e.name)) throw fallo(504, 'La consulta está tardando demasiado. Reintenta o completa el formulario manualmente.');
    throw fallo(502, 'No se pudo conectar con la consulta vehicular. Puedes completar los datos manualmente.');
  }
  if (response.status === 404) throw fallo(404, 'No se encontraron datos para esta placa. Comprueba la placa o completa el formulario manualmente.');
  if ([401, 403].includes(response.status)) throw fallo(503, 'El servicio de placas requiere revisar su configuración. Puedes completar los datos manualmente.');
  if (response.status === 429) throw fallo(429, 'Se alcanzó el límite de consultas de placas. Inténtalo más tarde.');
  if (!response.ok) throw fallo(502, 'El proveedor de datos vehiculares no está disponible.');
  let json;
  try { json = await response.json(); } catch { throw fallo(502, 'El proveedor devolvió una respuesta inválida.'); }
  if (json.success === false) throw fallo(404, 'No se encontraron datos para esta placa.');
  const d = json.data;
  if (json.success !== true || !d || normalizarPlacaProveedor(d.plate) !== placa) throw fallo(502, 'La respuesta no corresponde a la placa consultada.');
  const datos = datosVehiculo({ marca: d.brand, modelo: d.model, color: d.color, n_serie: d.serie, vin: d.vin, n_motor: d.motor });
  if (!datos.marca && !datos.modelo) throw fallo(502, 'El proveedor no devolvió datos útiles del vehículo.');
  return { placa, fuente: 'Consulta vehicular', registrado: false, datos };
}

module.exports = { normalizarPlaca, normalizarPlacaProveedor, datosVehiculo, consultarProveedor };
