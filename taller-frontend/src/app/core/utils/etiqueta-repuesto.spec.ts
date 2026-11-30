// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { crearEtiqueta, textoUbicacion } from './etiqueta-repuesto';
import { coincideRepuesto } from './busqueda-repuestos';
import '@angular/compiler';
import { validarSalida } from '../../shared/components/ubicacion-salida/ubicacion-salida';

beforeAll(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ measureText: (t: string) => ({ width: t.length * 8 }) } as any); });
afterAll(() => vi.restoreAllMocks());

describe('Etiquetas y ubicación de repuestos', () => {
  const u = { zona: 'tienda' as const, estante: 'A', posicion: '1', cantidad: 3 };
  it('imprime barras escaneables, descripción y ubicación sin interpretar HTML del producto', () => {
    const r = { nombre: '<img src=x onerror=alert(1)>', descripcion: 'Filtro original para Toyota Yaris', codigo_barra: 'RJM-00000001' };
    const etiqueta = crearEtiqueta(document, r, u);
    expect(etiqueta.querySelector('img')).toBeNull();
    expect(etiqueta.textContent).toContain(r.nombre);
    expect(etiqueta.textContent).toContain(r.descripcion);
    expect(etiqueta.textContent).toContain('Tienda · A1');
    expect(etiqueta.querySelectorAll('svg rect').length).toBeGreaterThan(10);
    expect(etiqueta.textContent).toContain(r.codigo_barra);
  });
  it('rechaza etiquetas sin código y permite buscar almacén o posición', () => {
    expect(()=>crearEtiqueta(document,{ nombre: 'Filtro' })).toThrow('Guarda');
    expect(textoUbicacion({ ...u, zona: 'sin_ubicar' })).toBe('Sin ubicar');
    expect(coincideRepuesto({ nombre: 'Filtro', ubicaciones_stock: [u] }, 'tienda A1 filtro')).toBe(true);
    expect(coincideRepuesto({ nombre: 'Filtro', ubicaciones_stock: [u] }, 'almacén')).toBe(false);
  });
  it('exige elegir la ubicación y valida su cantidad aunque el stock global sea mayor', () => {
    const form: any = { cantidad: 4, _ubicaciones: [u] };
    expect(validarSalida(form)).toContain('Selecciona');
    form.ubicacion_salida = u;
    expect(validarSalida(form)).toContain('supera');
    form.cantidad=2; expect(validarSalida(form)).toBe('');
    form.cantidad=1.5; expect(validarSalida(form)).not.toBe('');
    form.cantidad=1; form.ubicacion_salida={ ...u, posicion: '99' };
    expect(validarSalida(form)).not.toBe('');
  });
});
