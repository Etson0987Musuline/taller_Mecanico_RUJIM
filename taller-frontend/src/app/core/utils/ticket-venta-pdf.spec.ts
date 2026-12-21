import { describe, expect, it } from 'vitest';
import { crearDatosTicket, generarTicketPdf } from './ticket-venta-pdf';

describe('Ticket de venta PDF', () => {
  const actual = {
    numero: 'B-2026-1', cliente: 'Cliente', fecha: '2026-12-21T12:00:00Z', metodo: 'yape',
    items: [{ nombre: 'Filtro de aire', cantidad: 2, precio_unitario: 25, descuento: 5 }],
    subtotal: 40, igv: 7.2, incluye_igv: true, total: 47.2,
  };

  it('aplica el descuento una sola vez en la venta actual y el historial', () => {
    const nuevo = crearDatosTicket(actual, 'actual');
    const historial = crearDatosTicket({
      numero: actual.numero, cliente_nombre: actual.cliente, created_at: actual.fecha,
      metodo_pago: 'yape', subtotal: '40', igv: '7.2', incluye_igv: true, total: '47.2',
      detalle: [{ producto: 'Filtro de aire', cantidad: 2, precio_unitario: 20, descuento: 5, subtotal: 40 }],
    }, 'historial');
    expect(nuevo.lineas).toEqual(historial.lineas);
    expect(nuevo.lineas[0]).toEqual({ nombre: 'Filtro de aire', cantidad: 2, precio: 20, importe: 40 });
    expect(historial.total).toBe(47.2);
  });

  it('genera un archivo PDF con nombre y contenido reales', async () => {
    const archivo = await generarTicketPdf(crearDatosTicket(actual, 'actual'));
    expect(archivo.name).toBe('ticket-B-2026-1.pdf');
    expect(archivo.type).toBe('application/pdf');
    expect(archivo.size).toBeGreaterThan(100);
    const contenido = await new Promise<string>((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result));
      lector.onerror = reject;
      lector.readAsText(archivo);
    });
    expect(contenido.startsWith('%PDF-')).toBe(true);
    expect(contenido).toContain('Filtro de aire');
  });
});
