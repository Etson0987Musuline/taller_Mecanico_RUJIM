import '@angular/compiler';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VentasComponent } from './ventas';

function venta() {
  const componente = Object.create(VentasComponent.prototype) as VentasComponent;
  componente.ventaExitosa = {
    fecha: new Date(), numero: 'B001', cliente: '<img src=x onerror=alert(1)>',
    dni: '<script>alert(1)</script>', metodo: 'efectivo',
    items: [{ nombre: 'Filtro <b>original</b> & aceite', cantidad: 1, precio_unitario: 118, descuento: 0 }],
    subtotal: 100, igv: 18, total: 118, totalDescuentos: 0
  };
  return componente;
}

describe('Impresión de ventas', () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('imprime nombres como texto sin ejecutar etiquetas HTML', () => {
    vi.useFakeTimers();
    const doc = document.implementation.createHTMLDocument();
    const print = vi.fn();
    vi.spyOn(window, 'open').mockReturnValue({ document: doc, focus: vi.fn(), print, closed: false } as any);
    venta().imprimirBoleta();
    expect(doc.querySelector('img,script')).toBeNull();
    expect(doc.body.textContent).toContain('Filtro <b>original</b> & aceite');
    expect(doc.body.textContent).toContain('<img src=x onerror=alert(1)>');
    vi.runAllTimers();
    expect(print).toHaveBeenCalledOnce();
  });
  it('descarga una boleta cuando las ventanas emergentes están bloqueadas', () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'open').mockReturnValue(null);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    const crear = vi.fn(() => 'blob:boleta');
    const revocar = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: crear, revokeObjectURL: revocar });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function(this: HTMLAnchorElement) {
      expect(this.download).toBe('boleta-B001.html');
    });
    expect(() => venta().imprimirBoleta()).not.toThrow();
    expect(click).toHaveBeenCalledOnce();
    expect(crear).toHaveBeenCalledOnce();
    vi.runAllTimers();
    expect(revocar).toHaveBeenCalledWith('blob:boleta');
  });
  it('no abre ventanas si no hay venta confirmada', () => {
    const abrir = vi.spyOn(window, 'open');
    const componente = venta(); componente.ventaExitosa = null;
    componente.imprimirBoleta();
    expect(abrir).not.toHaveBeenCalled();
  });
});
