function validarRepuesto(datos, creando = false) {
  if (typeof datos.nombre !== 'string' || !datos.nombre.trim()) return 'El nombre del repuesto es obligatorio';
  const enteros = ['stock_minimo', 'cantidad_mayor', ...(creando ? ['stock'] : [])];
  const precios = ['precio_compra', 'precio_venta', 'precio_mayor', 'precio_dist1', 'precio_dist2', 'precio_dist3'];
  for (const campo of [...enteros, ...precios]) {
    const valor = datos[campo];
    if (valor === undefined || valor === null || valor === '') continue;
    const numero = Number(valor);
    if (!['number', 'string'].includes(typeof valor) || !Number.isFinite(numero) || numero < 0 ||
        (enteros.includes(campo) && !Number.isSafeInteger(numero))) {
      return `El campo ${campo} debe ser un número ${enteros.includes(campo) ? 'entero ' : ''}mayor o igual a cero`;
    }
  }
  if (datos.moneda && !['PEN', 'USD'].includes(datos.moneda)) return 'Selecciona soles (PEN) o dólares (USD)';
  return null;
}
module.exports = { validarRepuesto };
