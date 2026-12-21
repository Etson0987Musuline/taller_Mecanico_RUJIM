import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { AuthService } from '../core/services/auth.service';
import { ClientesComponent } from './clientes/clientes';
import { VehiculosComponent } from './vehiculos/vehiculos';
import { ServiciosComponent } from './servicios/servicios';
import { FacturasComponent } from './facturas/facturas';
import { UsuariosComponent } from './usuarios/usuarios';

const paneles: [string, Type<unknown>, string][] = [
  ['clientes', ClientesComponent, 'Nuevo cliente'],
  ['vehículos', VehiculosComponent, 'Nuevo vehículo'],
  ['servicios', ServiciosComponent, 'Nuevo servicio'],
  ['facturación', FacturasComponent, 'Nueva factura'],
  ['usuarios', UsuariosComponent, 'Nuevo usuario'],
];

describe('Formularios de los paneles', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each(paneles)('%s abre su formulario desde el botón', async (_nombre, componente, etiqueta) => {
    await TestBed.configureTestingModule({
      imports: [componente],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), {
        provide: AuthService,
        useValue: { getUsuario: () => ({ id: 1, nombre: 'Administrador', rol: 'admin' }), getRol: () => 'admin' },
      }],
    }).compileComponents();
    const fixture = TestBed.createComponent(componente);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.match(() => true).forEach(peticion => peticion.flush([]));
    fixture.detectChanges();
    const botones = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    const boton = botones.find(b => b.textContent?.trim().includes(etiqueta));
    expect(boton).toBeDefined();
    boton!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.modal-custom')).not.toBeNull();
    fixture.destroy();
    http.verify();
  });
});
