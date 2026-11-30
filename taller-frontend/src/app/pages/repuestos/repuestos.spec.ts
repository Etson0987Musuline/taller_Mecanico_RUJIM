import '@angular/compiler';
import { describe, expect, it, vi } from 'vitest';
import { Subject, of, throwError } from 'rxjs';
import { RepuestosComponent } from './repuestos';

function componente() {
  const component = Object.create(RepuestosComponent.prototype) as RepuestosComponent;
  Object.assign(component, { busqueda: 'filtro Toyota', repuestos: [], filtrados: [], seleccionados: new Set(), cdr: { detectChanges: vi.fn() }, sugerenciasWeb: [], buscandoWeb: false, consultaWeb: '', errorWeb: '', url: '/api/repuestos' });
  return component;
}

describe('Sugerencias web de repuestos', () => {
  it('muestra sugerencias dentro del catálogo sin incorporarlas al inventario', () => {
    const c = componente();
    const resultados = [{ titulo: 'Filtro', descripcion: 'Información externa', url: 'https://ejemplo.test', dominio: 'ejemplo.test' }];
    const get = vi.fn(() => of({ resultados })); Object.assign(c, { http: { get } });
    c.buscarEnInternet();
    expect(get).toHaveBeenCalledWith('/api/repuestos/sugerencias-web', { params: { q: 'filtro Toyota' } });
    expect(c.sugerenciasWeb).toEqual(resultados); expect(c.repuestos).toEqual([]); expect(c.buscandoWeb).toBe(false);
  });
  it('cancela una búsqueda anterior al editar el texto y descarta sus resultados', () => {
    const c = componente(), respuesta = new Subject<any>(); Object.assign(c, { http: { get: () => respuesta } });
    c.buscarEnInternet(); c.busqueda = 'bomba'; c.filtrar();
    respuesta.next({ resultados: [{ titulo: 'Filtro anterior' }] });
    expect(c.consultaWeb).toBe(''); expect(c.sugerenciasWeb).toEqual([]); expect(c.buscandoWeb).toBe(false);
  });
  it('explica la falta de configuración sin perder los resultados locales', () => {
    const c = componente(); c.filtrados = [{ nombre: 'Filtro local' }];
    Object.assign(c, { http: { get: () => throwError(() => ({ error: { mensaje: 'Proveedor pendiente de configuración.' } })) } });
    c.buscarEnInternet(); expect(c.errorWeb).toContain('pendiente'); expect(c.filtrados).toHaveLength(1); expect(c.buscandoWeb).toBe(false);
  });
});

describe('Edición de ubicación física', () => {
  it('conserva lo escrito en una fila sin ubicar y pide elegir el lugar antes de enviarlo', () => {
    const c = componente();
    const put = vi.fn(); Object.assign(c, { http: { put } });
    c.ubicacionesForm = [{ zona: 'sin_ubicar', estante: 'A', posicion: '1', cantidad: 3 }];
    c.guardarUbicaciones();
    expect(put).not.toHaveBeenCalled();
    expect(c.errorUbicaciones).toContain('Tienda o Almacén');
    expect(c.ubicacionesForm[0].estante).toBe('A');
    expect(c.ubicacionesForm[0].posicion).toBe('1');
  });
  it('guarda el estante editado con su cantidad y el estado anterior para detectar conflictos', () => {
    const c = componente(); const response = new Subject<any>();
    const put = vi.fn(() => response); Object.assign(c, { http: { put } });
    c.ubicacionProducto = { id: 25, stock: 3 };
    c.ubicacionesAnterior = [{ zona: 'sin_ubicar', estante: '', posicion: '', cantidad: 3 }];
    c.ubicacionesForm = [{ zona: 'tienda', estante: ' b ', posicion: '2', cantidad: 3 }];
    c.guardarUbicaciones();
    expect(put).toHaveBeenCalledWith('/api/repuestos/25/ubicaciones', {
      anterior: c.ubicacionesAnterior,
      ubicaciones: [{ zona: 'tienda', estante: 'B', posicion: '2', cantidad: 3 }],
    });
  });
});
