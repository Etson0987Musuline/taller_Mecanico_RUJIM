import type { UbicacionRepuesto } from './etiqueta-repuesto';

export type AjusteStock =
  | { tipo: 'sin_cambio' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'ajuste'; ubicaciones: UbicacionRepuesto[] };

export function prepararAjusteStock(
  actual: number, nuevo: unknown, anteriores: UbicacionRepuesto[] | null, indice: number | null,
): AjusteStock {
  const cantidad = nuevo === null || nuevo === undefined || nuevo === '' ? NaN : Number(nuevo);
  if (!Number.isSafeInteger(cantidad) || cantidad < 0 || cantidad > 100000000)
    return { tipo: 'error', mensaje: 'Ingresa una cantidad entera entre 0 y 100 000 000.' };
  if (cantidad === actual) return { tipo: 'sin_cambio' };
  if (!anteriores) return { tipo: 'error', mensaje: 'No se cargó la distribución del producto. Actualiza la página antes de cambiar la cantidad.' };

  const ubicaciones: UbicacionRepuesto[] = anteriores.length
    ? anteriores.map(u => ({ ...u }))
    : [{ zona: 'sin_ubicar', estante: '', posicion: '', cantidad: actual }];
  if (ubicaciones.reduce((s, u) => s + Number(u.cantidad), 0) !== actual)
    return { tipo: 'error', mensaje: 'El total y la distribución no coinciden. Revisa las ubicaciones del producto.' };
  const elegido = ubicaciones.length === 1 ? 0 : indice;
  if (elegido === null || !Number.isInteger(elegido) || !ubicaciones[elegido])
    return { tipo: 'error', mensaje: 'Elige la ubicación donde se sumará o descontará la diferencia.' };
  const resultado = Number(ubicaciones[elegido].cantidad) + cantidad - actual;
  if (resultado < 0) return { tipo: 'error', mensaje: 'Esa ubicación no tiene suficientes unidades para el descuento. Ajusta la distribución.' };
  ubicaciones[elegido].cantidad = resultado;
  return { tipo: 'ajuste', ubicaciones };
}
