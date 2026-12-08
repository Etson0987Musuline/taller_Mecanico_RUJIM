import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

interface LogoRespuesta { url?: string; mensaje?: string; }

@Injectable({ providedIn: 'root' })
export class BrandingService {
  private readonly endpoint = `${environment.apiUrl}/branding/logo`;
  readonly logoUrl = signal('/img/logo-white.png');

  constructor(private http: HttpClient) { this.cargarLogo(); }

  cargarLogo(): void {
    this.http.get<LogoRespuesta>(this.endpoint).subscribe({
      next: respuesta => {
        if (respuesta.url) this.logoUrl.set(respuesta.url);
      }
    });
  }

  subirLogo(archivo: File): Observable<LogoRespuesta> {
    const datos = new FormData();
    datos.append('logo', archivo);
    return this.http.post<LogoRespuesta>(this.endpoint, datos).pipe(
      tap(respuesta => { if (respuesta.url) this.logoUrl.set(respuesta.url); })
    );
  }

  restaurarLogo(): Observable<LogoRespuesta> {
    return this.http.delete<LogoRespuesta>(this.endpoint).pipe(
      tap(respuesta => this.logoUrl.set(respuesta.url || '/img/logo-white.png'))
    );
  }
}
