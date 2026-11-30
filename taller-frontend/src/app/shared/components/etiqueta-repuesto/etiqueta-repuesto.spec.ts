// @vitest-environment jsdom
import '@angular/compiler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementRef } from '@angular/core';
import { EtiquetaRepuestoComponent } from './etiqueta-repuesto';
import { RepuestosComponent } from '../../../pages/repuestos/repuestos';

let componente: EtiquetaRepuestoComponent;
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: (s: string) => ({ width: s.length * 8 }) } as any);
  componente = new EtiquetaRepuestoComponent({ detectChanges: vi.fn() } as any);
  componente.repuesto = { id: 10, nombre: 'Filtro Toyota', descripcion: 'Filtro de aire', codigo_barra: 'RJM-00000010', ubicaciones_stock: [] };
  const dialogo = document.createElement('section'); dialogo.tabIndex = -1;
  const vista = document.createElement('div'); dialogo.appendChild(vista); document.body.appendChild(dialogo);
  componente.vista = new ElementRef(vista); componente.dialogo = new ElementRef(dialogo);
});
afterEach(() => { componente.ngOnDestroy(); document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Etiqueta visible sin ventanas emergentes', () => {
  it('el botón elige el producto y la vista dibuja las barras aunque el navegador bloquee window.open', () => {
    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    const pagina = Object.create(RepuestosComponent.prototype) as RepuestosComponent;
    Object.assign(pagina, { cdr: { detectChanges: vi.fn() } });
    pagina.imprimirEtiqueta(componente.repuesto);
    expect(pagina.etiquetaProducto).toBe(componente.repuesto);
    componente.ngAfterViewInit();
    expect(componente.lista).toBe(true);
    expect(componente.vista.nativeElement.querySelectorAll('svg rect').length).toBeGreaterThan(10);
    expect(componente.vista.nativeElement.textContent).toContain('RJM-00000010');
    expect(abrir).not.toHaveBeenCalled();
  });
  it('muestra una etiqueta por ubicación con unidades y permite verla aun con stock cero', () => {
    componente.repuesto.ubicaciones_stock = [
      { zona: 'tienda', estante: 'A', posicion: '1', cantidad: 3 },
      { zona: 'almacen', estante: 'B', posicion: '2', cantidad: 8 },
      { zona: 'sin_ubicar', estante: '', posicion: '', cantidad: 0 },
    ];
    componente.ngAfterViewInit();
    expect(componente.vista.nativeElement.querySelectorAll('article')).toHaveLength(2);
    expect(componente.vista.nativeElement.textContent).toContain('Almacén · B2');
  });
  it('prepara solo las etiquetas para imprimir y limpia los nodos al cerrar la impresión', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    componente.ngAfterViewInit(); componente.imprimir();
    expect(print).toHaveBeenCalledTimes(1);
    expect(document.querySelector('#rujim-etiquetas-impresion svg')).not.toBeNull();
    window.dispatchEvent(new Event('afterprint'));
    expect(document.getElementById('rujim-etiquetas-impresion')).toBeNull();
    expect(componente.vista.nativeElement.querySelector('svg')).not.toBeNull();
  });
  it('informa un código inválido dentro de la vista', () => {
    componente.repuesto.codigo_barra=''; componente.ngAfterViewInit();
    expect(componente.lista).toBe(false);
    expect(componente.error).toContain('código válido');
  });
  it('descarga un archivo autónomo con barras y texto seguro para abrirlo en otro navegador', async () => {
    vi.useFakeTimers(); let blob: Blob | undefined;
    const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: vi.fn((b: Blob) => { blob=b; return 'blob:etiqueta-test'; }), revokeObjectURL: revoke });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    componente.repuesto.descripcion='<script>alert(1)</script>';
    componente.ngAfterViewInit(); componente.descargar();
    expect(click).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    const html = await new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload=()=>resolve(String(r.result)); r.onerror=reject; r.readAsText(blob!); });
    expect(html).toContain('<svg'); expect(html).toContain('RJM-00000010');
    expect(html).toContain('&lt;script&gt;'); expect(html).not.toContain('<script>');
  });
});
