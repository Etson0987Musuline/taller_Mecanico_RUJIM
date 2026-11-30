import JsBarcode from 'jsbarcode';

export interface UbicacionRepuesto {
  zona: 'tienda' | 'almacen' | 'sin_ubicar';
  estante: string;
  posicion: string;
  cantidad: number;
}

export function textoUbicacion(u: UbicacionRepuesto): string {
  if (u.zona === 'sin_ubicar') return 'Sin ubicar';
  const zona = u.zona === 'tienda' ? 'Tienda' : 'Almacén';
  return `${zona} · ${u.estante}${u.posicion}`;
}

// Construir con nodos de texto evita interpretar HTML de nombres importados.
export function crearEtiqueta(doc: Document, repuesto: any, ubicacion?: UbicacionRepuesto): HTMLElement {
  const etiqueta = doc.createElement('article');
  etiqueta.className = 'etiqueta';
  const texto = (tag: string, value: string) => {
    const nodo = doc.createElement(tag); nodo.textContent = value; etiqueta.appendChild(nodo);
  };
  texto('small', 'TALLER RUJIM');
  texto('h2', repuesto.nombre || 'Repuesto');
  if (repuesto.descripcion) texto('p', repuesto.descripcion);
  if (ubicacion) texto('strong', textoUbicacion(ubicacion));
  const codigo = String(repuesto.codigo_barra || '').trim();
  if (!codigo) throw new Error('Guarda el repuesto para obtener su código de barras.');
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svg, codigo, { format: 'CODE128', width: 2, height: 65, margin: 12, fontSize: 16, displayValue: true });
  etiqueta.appendChild(svg);
  return etiqueta;
}

export const ESTILO_ETIQUETAS = `.etiquetas-rujim{display:flex;flex-wrap:wrap;gap:12px;font-family:Arial,sans-serif;color:#000;background:white}.etiquetas-rujim .etiqueta{box-sizing:border-box;width:90mm;max-width:100%;border:1px dashed #777;padding:4mm;break-inside:avoid;overflow-wrap:anywhere}.etiquetas-rujim h2{font-size:14px;margin:6px 0}.etiquetas-rujim p{font-size:11px;margin:5px 0;white-space:pre-wrap}.etiquetas-rujim strong{display:block;font-size:15px}.etiquetas-rujim svg{max-width:100%;height:auto;display:block;margin:4px auto}@media print{@page{margin:10mm}}`;
