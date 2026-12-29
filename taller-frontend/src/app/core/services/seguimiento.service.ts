import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SeguimientoService {
  private url = `${environment.apiUrl}/seguimiento`;
  constructor(private http: HttpClient) {}

  consultarPorNombre(nombre: string) {
    return this.http.get<any[]>(`${this.url}/nombre/${encodeURIComponent(nombre)}`);
  }
  consultarPorDni(dni: string) {
    return this.http.get<any[]>(`${this.url}/dni/${encodeURIComponent(dni)}`);
  }
  consultarPorPlaca(placa: string) {
    return this.http.get<any[]>(`${this.url}/placa/${encodeURIComponent(placa)}`);
  }
}
