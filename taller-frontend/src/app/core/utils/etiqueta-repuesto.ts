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

export function abrirEtiquetas(repuesto: any, ubicaciones: UbicacionRepuesto[]): void {
  // Validar antes de abrir para no dejar ventanas vacías en caso de código incompatible.
  const validador: any = {};
  JsBarcode(validador, String(repuesto.codigo_barra || ''), { format: 'CODE128' });
  const ventana = window.open('', '_blank', 'width=850,height=650');
  if (!ventana) throw new Error('Permite las ventanas emergentes para imprimir la etiqueta.');
  ventana.opener = null;
  const doc = ventana.document;
  doc.title = 'Etiquetas de repuestos · RUJIM';
  doc.documentElement.lang = 'es';
  const estilo = doc.createElement('style');
  estilo.textContent = `body{font-family:Arial,sans-serif;margin:20px;color:#000;background:white}.etiquetas{display:flex;flex-wrap:wrap;gap:12px}.etiqueta{box-sizing:border-box;width:90mm;border:1px dashed #777;padding:4mm;break-inside:avoid;overflow-wrap:anywhere}h2{font-size:14px;margin:6px 0}p{font-size:11px;margin:5px 0;white-space:pre-wrap}strong{display:block;font-size:15px}svg{max-width:100%;height:auto;display:block;margin:4px auto}button{padding:10px 20px;margin-bottom:18px}@media print{body{margin:0}button,.ayuda{display:none}.etiqueta{border:1px solid #ddd}@page{margin:10mm}}`;
  doc.head.appendChild(estilo);
  const boton = doc.createElement('button'); boton.textContent = 'Imprimir etiquetas';
  boton.onclick = () => ventana.print(); doc.body.appendChild(boton);
  const ayuda = doc.createElement('p'); ayuda.className = 'ayuda';
  ayuda.textContent = 'Una etiqueta por ubicación. Imprime a escala 100 % y comprueba la lectura con tu escáner.';
  doc.body.appendChild(ayuda);
  const contenedor = doc.createElement('div'); contenedor.className = 'etiquetas';
  for (const u of ubicaciones.length ? ubicaciones : [undefined]) contenedor.appendChild(crearEtiqueta(doc, repuesto, u));
  doc.body.appendChild(contenedor);
}
