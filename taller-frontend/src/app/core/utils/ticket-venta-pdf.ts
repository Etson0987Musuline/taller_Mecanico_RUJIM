export interface LineaTicketVenta {
  nombre: string;
  cantidad: number;
  precio: number;
  importe: number;
}

export interface TicketVenta {
  numero: string;
  cliente: string;
  fecha: string;
  metodo: string;
  lineas: LineaTicketVenta[];
  subtotal: number;
  igv: number;
  incluyeIgv: boolean;
  total: number;
}

const numero = (valor: unknown, defecto = 0): number => {
  if (valor === null || valor === undefined || valor === '') return defecto;
  const n = Number(valor);
  return Number.isFinite(n) ? n : defecto;
};

// La venta recién creada conserva precios originales. En el historial los precios ya incluyen el descuento.
export function crearDatosTicket(venta: any, origen: 'actual' | 'historial'): TicketVenta {
  const detalle: any[] = (origen === 'actual' ? venta.items : venta.detalle) || [];
  const lineas = detalle.map(item => {
    const cantidad = numero(item.cantidad);
    const precio = Math.max(0, numero(item.precio_unitario) - (origen === 'actual' ? numero(item.descuento) : 0));
    return {
      nombre: String(item.nombre || item.producto || 'Producto'), cantidad, precio,
      importe: numero(item.subtotal, Math.round(precio * cantidad * 100) / 100),
    };
  });
  const subtotal = numero(venta.subtotal, lineas.reduce((s, l) => s + l.importe, 0));
  const igv = numero(venta.igv);
  const fecha = new Date(origen === 'actual' ? venta.fecha : venta.created_at);
  return {
    numero: String(venta.numero || 'Venta'), cliente: String(venta.cliente || venta.cliente_nombre || 'Cliente general'),
    fecha: Number.isNaN(fecha.getTime()) ? 'Fecha no disponible' : fecha.toLocaleString('es-PE', { timeZone: 'America/Lima' }),
    metodo: String(venta.metodo || venta.metodo_pago || ''), lineas, subtotal, igv,
    incluyeIgv: venta.incluye_igv ?? igv > 0, total: numero(venta.total, subtotal + igv),
  };
}

export async function generarTicketPdf(ticket: TicketVenta): Promise<File> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const moneda = (valor: number) => `S/ ${valor.toFixed(2)}`;
  const margen = 16;
  let y = 22;
  const texto = (valor: string, x: number, posY: number, opciones?: { align: 'right' }) =>
    pdf.text(valor, x, posY, opciones);
  const cabeceraTabla = () => {
    pdf.setFillColor(237, 241, 245);
    pdf.rect(margen, y - 5, 178, 9, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    texto('Producto', margen + 2, y + 1);
    texto('Cant.', 124, y + 1, { align: 'right' });
    texto('Precio', 156, y + 1, { align: 'right' });
    texto('Importe', 192, y + 1, { align: 'right' });
    pdf.setFont('helvetica', 'normal');
    y += 10;
  };
  pdf.setTextColor(25, 42, 60);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  texto('Taller RUJIM', margen, y);
  y += 9;
  pdf.setFontSize(14);
  texto('Ticket de venta', margen, y);
  y += 10;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  for (const linea of [`Número: ${ticket.numero}`, `Fecha: ${ticket.fecha}`, `Cliente: ${ticket.cliente}`, `Pago: ${ticket.metodo || 'Sin indicar'}`]) {
    const partes: string[] = pdf.splitTextToSize(linea, 178);
    for (const parte of partes) { texto(parte, margen, y); y += 5; }
  }
  y += 5;
  cabeceraTabla();
  for (const linea of ticket.lineas) {
    const nombre: string[] = pdf.splitTextToSize(linea.nombre, 91);
    const alto = Math.max(1, nombre.length) * 5 + 4;
    if (y + alto > 274) { pdf.addPage(); y = 20; cabeceraTabla(); }
    pdf.setFontSize(10);
    nombre.forEach((parte, i) => texto(parte, margen + 2, y + i * 5));
    texto(String(linea.cantidad), 124, y, { align: 'right' });
    texto(moneda(linea.precio), 156, y, { align: 'right' });
    texto(moneda(linea.importe), 192, y, { align: 'right' });
    y += alto;
    pdf.setDrawColor(220, 225, 230);
    pdf.line(margen, y - 2, 194, y - 2);
  }
  if (y + 36 > 280) { pdf.addPage(); y = 22; }
  y += 5;
  pdf.setFontSize(11);
  texto('Subtotal', 150, y); texto(moneda(ticket.subtotal), 192, y, { align: 'right' });
  y += 7;
  texto(ticket.incluyeIgv ? 'IGV (18%)' : 'IGV no aplicado', 150, y);
  texto(moneda(ticket.igv), 192, y, { align: 'right' });
  y += 9;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  texto('Total', 150, y); texto(moneda(ticket.total), 192, y, { align: 'right' });
  const paginas = pdf.getNumberOfPages();
  for (let p = 1; p <= paginas; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(95, 105, 115);
    texto(`Taller RUJIM  ·  ${p}/${paginas}`, margen, 289);
  }
  const nombre = ticket.numero.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80) || 'venta';
  return new File([pdf.output('blob')], `ticket-${nombre}.pdf`, { type: 'application/pdf' });
}
