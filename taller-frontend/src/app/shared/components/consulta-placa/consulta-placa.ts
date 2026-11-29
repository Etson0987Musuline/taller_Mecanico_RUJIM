import { Component, Input, Output, EventEmitter, OnChanges, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { environment } from '../../../../environments/environment';

const CAMPOS = ['marca', 'modelo', 'color', 'tipo', 'anio', 'anio_modelo', 'n_motor', 'n_serie', 'vin', 'estado_vehiculo'];

@Component({
  selector: 'app-consulta-placa', standalone: true, imports: [CommonModule, FormsModule],
  template: `
    <label class="form-label small fw-semibold">Placa *
      <input class="form-control text-uppercase mt-1" [ngModel]="formulario.placa" (ngModelChange)="cambiar($event)"
        placeholder="Ej. ABC-123" maxlength="12" [disabled]="deshabilitado" autocomplete="off"
        (keydown.enter)="$event.preventDefault(); consultar()">
    </label>
    <button *ngIf="!deshabilitado" type="button" class="btn btn-outline-primary btn-sm ms-2"
      (click)="consultar()" [disabled]="cargando || !placaValida">{{ cargando ? 'Consultando…' : 'Consultar placa' }}</button>
    <p class="small text-muted mb-1" *ngIf="!deshabilitado">Al completar la placa se consultan los datos disponibles. Confirma el cliente y el kilometraje por separado.</p>
    <p class="small mb-1" [class.text-danger]="esError" role="status" aria-live="polite">{{ mensaje }}</p>
    <p class="small text-muted mb-0" *ngIf="deshabilitado">La placa del vehículo registrado no se modifica.</p>
  `,
})
export class ConsultaPlacaComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) formulario: any = {};
  @Input() deshabilitado = false;
  @Output() completado = new EventEmitter<void>();
  cargando = false;
  mensaje = '';
  esError = false;
  private timer?: ReturnType<typeof setTimeout>;
  private solicitud?: Subscription;
  private aplicados: Record<string, unknown> = {};
  private ultimaPlaca = '';

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  get placaValida(): string | null {
    const raw = String(this.formulario?.placa || '').trim().toUpperCase();
    if (!/^[A-Z0-9 -]+$/.test(raw)) return null;
    const placa = raw.replace(/[ -]/g, '');
    return /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{6,7}$/.test(placa) ? placa : null;
  }

  private cancelar() { clearTimeout(this.timer); this.solicitud?.unsubscribe(); this.cargando = false; }
  ngOnChanges() { this.cancelar(); this.aplicados = {}; this.ultimaPlaca = ''; this.mensaje = ''; this.esError = false; }
  ngOnDestroy() { this.cancelar(); }

  cambiar(value: string) {
    this.cancelar();
    this.formulario.placa = value.toUpperCase();
    const placa = this.placaValida;
    if (placa !== this.ultimaPlaca) {
      for (const [campo, dato] of Object.entries(this.aplicados)) {
        if (this.formulario[campo] === dato) this.formulario[campo] = '';
      }
      this.aplicados = {};
      this.mensaje = ''; this.esError = false;
      this.ultimaPlaca = '';
      this.completado.emit();
    }
    if (placa && placa !== this.ultimaPlaca) this.timer = setTimeout(() => this.consultar(), 650);
  }

  consultar() {
    this.cancelar();
    if (this.deshabilitado) return;
    const placa = this.placaValida;
    if (!placa) { this.mensaje = 'Revisa la placa: debe contener 6 o 7 letras y números.'; this.esError = true; return; }
    const formulario = this.formulario;
    this.cargando = true; this.esError = false; this.mensaje = 'Buscando datos del vehículo…';
    this.cdr.markForCheck();
    this.solicitud = this.http.get<any>(`${environment.apiUrl}/vehiculos/consulta-placa/${encodeURIComponent(placa)}`).subscribe({
      next: respuesta => {
        if (this.formulario !== formulario || this.placaValida !== placa) return;
        this.cargando = false;
        if (respuesta.placa !== placa || !respuesta.datos || typeof respuesta.datos !== 'object') {
          this.esError = true; this.mensaje = 'La respuesta no corresponde al vehículo. Puedes completar sus datos manualmente.';
          this.cdr.markForCheck(); return;
        }
        let cantidad = 0;
        for (const campo of CAMPOS) {
          const valor = respuesta.datos[campo];
          if ((typeof valor !== 'string' && typeof valor !== 'number') || valor === '') continue;
          if (formulario[campo] !== undefined && formulario[campo] !== null && formulario[campo] !== '') continue;
          formulario[campo] = valor; this.aplicados[campo] = valor; cantidad++;
        }
        this.ultimaPlaca = placa;
        this.mensaje = respuesta.registrado
          ? 'Este vehículo ya está registrado. Revisa su ficha existente para evitar duplicarlo. Se completaron los campos vacíos disponibles.'
          : cantidad ? 'Datos disponibles completados. Revisa la información y completa los campos restantes antes de guardar.' : 'No hay campos vacíos que completar. Se conservaron los datos que escribiste.';
        this.completado.emit(); this.cdr.markForCheck();
      },
      error: error => {
        if (this.formulario !== formulario || this.placaValida !== placa) return;
        this.cargando = false; this.esError = true;
        this.mensaje = error.error?.mensaje || 'No se pudo consultar la placa. Puedes completar los datos manualmente.';
        this.cdr.markForCheck();
      },
    });
  }
}
