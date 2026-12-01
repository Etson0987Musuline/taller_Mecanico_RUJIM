import { beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { ClientesComponent } from './clientes';

describe('Listado de clientes', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])]
    }).compileComponents();
  });
  it('carga los clientes sin quedar en estado de espera', async () => {
    const fixture = TestBed.createComponent(ClientesComponent);
    fixture.detectChanges();
    await Promise.resolve();
    TestBed.inject(HttpTestingController).expectOne(req => req.url.endsWith('/clientes')).flush([]);
    await fixture.whenStable();
    expect(fixture.componentInstance.cargando).toBe(false);
    expect(fixture.componentInstance.clientes).toEqual([]);
    TestBed.inject(HttpTestingController).verify();
  });
});
