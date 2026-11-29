import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsultaPlacaComponent } from './consulta-placa';
import { environment } from '../../../../environments/environment';

describe('Autocompletado por placa de un vehículo nuevo', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ConsultaPlacaComponent], providers: [provideHttpClient(), provideHttpClientTesting()] }).compileComponents();
  });
  afterEach(() => { vi.useRealTimers(); TestBed.inject(HttpTestingController).verify({ ignoreCancelled: true }); });
  function crear(extra = {}) {
    const f = TestBed.createComponent(ConsultaPlacaComponent);
    f.componentRef.setInput('formulario', { cliente_id: 4, km_ingreso: 1234, ...extra }); f.detectChanges();
    return f;
  }
  const url = (p: string) => `${environment.apiUrl}/vehiculos/consulta-placa/${p}`;

  it('consulta al terminar de escribir y completa solo datos técnicos disponibles', async () => {
    const f = crear(); vi.useFakeTimers();
    const input = f.nativeElement.querySelector('input');
    input.value = 'abc-123'; input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(650);
    TestBed.inject(HttpTestingController).expectOne(url('ABC123')).flush({ placa: 'ABC123', registrado: false, datos: { marca: 'TOYOTA', modelo: 'YARIS', color: 'ROJO', cliente_id: 999, km_ingreso: 9999 } });
    expect(f.componentInstance.formulario).toMatchObject({ placa: 'ABC-123', marca: 'TOYOTA', modelo: 'YARIS', color: 'ROJO', cliente_id: 4, km_ingreso: 1234 });
    expect(f.componentInstance.formulario.anio).toBeUndefined();
  });
  it('no sobrescribe datos manuales y elimina solo autocompletados al cambiar placa', () => {
    const f = crear({ marca: 'Marca manual' });
    f.componentInstance.cambiar('ABC123'); f.componentInstance.consultar();
    TestBed.inject(HttpTestingController).expectOne(url('ABC123')).flush({ placa: 'ABC123', datos: { marca: 'Toyota', modelo: 'Yaris', color: 'Rojo' } });
    expect(f.componentInstance.formulario.marca).toBe('Marca manual');
    f.componentInstance.formulario.color = 'Azul corregido';
    f.componentInstance.cambiar('XYZ123');
    expect(f.componentInstance.formulario.modelo).toBe('');
    expect(f.componentInstance.formulario.color).toBe('Azul corregido');
    f.destroy();
  });
  it('cancela respuestas anteriores cuando cambia la placa', () => {
    const f = crear(); f.componentInstance.cambiar('ABC123'); f.componentInstance.consultar();
    const vieja = TestBed.inject(HttpTestingController).expectOne(url('ABC123'));
    f.componentInstance.cambiar('XYZ123'); f.componentInstance.consultar();
    expect(vieja.cancelled).toBe(true);
    TestBed.inject(HttpTestingController).expectOne(url('XYZ123')).flush({ placa: 'XYZ123', datos: { marca: 'KIA', modelo: 'RIO' } });
    expect(f.componentInstance.formulario.marca).toBe('KIA');
  });
  it('permite completar a mano si falta el proveedor y no inventa un resultado exitoso', () => {
    const f = crear(); f.componentInstance.cambiar('ABC123'); f.componentInstance.consultar();
    TestBed.inject(HttpTestingController).expectOne(url('ABC123')).flush({ mensaje: 'Consulta no habilitada. Completa los datos manualmente.' }, { status: 503, statusText: 'Unavailable' });
    expect(f.componentInstance.esError).toBe(true);
    expect(f.componentInstance.cargando).toBe(false);
    expect(f.componentInstance.formulario.marca).toBeUndefined();
  });
  it('no consulta placas incompletas ni en edición y avisa sobre registros existentes', () => {
    const f = crear(); f.componentInstance.cambiar('AB1'); f.componentInstance.consultar();
    TestBed.inject(HttpTestingController).expectNone(() => true);
    f.componentInstance.cambiar('ABC123'); f.componentInstance.consultar();
    TestBed.inject(HttpTestingController).expectOne(url('ABC123')).flush({ placa: 'ABC123', registrado: true, datos: { marca: 'KIA' } });
    expect(f.componentInstance.mensaje).toContain('ya está registrado');
    f.componentRef.setInput('deshabilitado', true); f.detectChanges(); f.componentInstance.consultar();
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });
});
