import '@angular/compiler';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FacturasComponent } from './facturas';

describe('Comprobante de servicios', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });
  it('conserva nombres y detalles como texto sin interpretar HTML', () => {
    vi.useFakeTimers();
    const doc = document.implementation.createHTMLDocument();
    const print = vi.fn();
    vi.spyOn(window, 'open').mockReturnValue({ document: doc, focus: vi.fn(), print, closed: false } as any);
    const componente = Object.create(FacturasComponent.prototype) as FacturasComponent;
    componente.datosBoleta = {
      numero: 'F001', cliente_nombre: '<img src=x onerror=alert(1)>', placa: '<b>ABC123</b>',
      servicios: [{ servicio: '<script>alert(1)</script>', precio: 10 }],
      repuestos: [{ repuesto: 'Filtro & aceite', cantidad: 1, precio_unitario: 90 }],
      subtotal: 100, igv: 18, total: 118, pago: { monto: 118, metodo: 'efectivo' }
    };
    componente.imprimirBoleta();
    expect(doc.querySelector('img,script,b')).toBeNull();
    expect(doc.body.textContent).toContain('<b>ABC123</b>');
    expect(doc.body.textContent).toContain('Filtro & aceite');
    vi.runAllTimers();
    expect(print).toHaveBeenCalledOnce();
  });
});
