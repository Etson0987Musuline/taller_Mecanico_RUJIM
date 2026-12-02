export function normalizarBusqueda(value: unknown): string {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function textoRepuesto(repuesto: Record<string, unknown>): string {
  return normalizarBusqueda([
    repuesto['nombre'], repuesto['descripcion'], repuesto['codigo'],
    repuesto['categoria'], repuesto['marca'], repuesto['codigo_barra'],
    ...(Array.isArray(repuesto['ubicaciones_stock']) ? repuesto['ubicaciones_stock'].map((u: any) => `${u.zona} ${u.estante}${u.posicion}`) : []),
    repuesto['codigo_original'], repuesto['codigo_oem'], repuesto['marca_oem'],
  ].filter(value => value != null).join(' '));
}

function distanciaEdicion(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    for (let j = 1; j <= b.length; j++) {
      actual[j] = Math.min(actual[j - 1] + 1, anterior[j] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    anterior = actual;
  }
  return anterior[b.length];
}

export function buscarRepuestos<T extends Record<string, unknown>>(repuestos: T[], consulta: string): T[] {
  const palabras = normalizarBusqueda(consulta).split(' ').filter(Boolean);
  if (!palabras.length) return repuestos;
  const exactos = repuestos.filter(repuesto => {
    const texto = textoRepuesto(repuesto);
    return palabras.every(palabra => texto.includes(palabra));
  });
  if (exactos.length) return exactos;

  const palabrasClave = palabras.filter(palabra => palabra.length >= 3);
  if (!palabrasClave.length) return [];
  return repuestos.map(repuesto => {
    const tokens = textoRepuesto(repuesto).split(' ');
    let aciertos = 0;
    const puntos = palabrasClave.reduce((total, palabra) => {
      if (tokens.some(token => token.includes(palabra))) return total + 2;
      const limite = palabra.length >= 6 ? 2 : 1;
      if (tokens.some(token => distanciaEdicion(palabra, token) <= limite)) {
        aciertos++;
        return total + 1;
      }
      return total;
    }, 0);
    const aciertosExactos = palabrasClave.filter(palabra => tokens.some(token => token.includes(palabra))).length;
    return { repuesto, puntos, completo: aciertosExactos + aciertos === palabrasClave.length };
  }).filter(item => item.completo)
    .sort((a, b) => b.puntos - a.puntos)
    .map(item => item.repuesto);
}

export function coincideRepuesto(repuesto: Record<string, unknown>, consulta: string): boolean {
  return buscarRepuestos([repuesto], consulta).length > 0;
}
