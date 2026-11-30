import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export function validarSalida(form: any): string {
  if (!form.ubicacion_salida) return 'Selecciona de qué ubicación se retira el repuesto.';
  const u = form.ubicacion_salida;
  const disponible = (form._ubicaciones || []).find((x: any) => x.zona === u.zona && x.estante === u.estante && x.posicion === u.posicion);
  if (!Number.isSafeInteger(Number(form.cantidad)) || Number(form.cantidad) < 1 || !disponible || Number(form.cantidad) > disponible.cantidad)
    return 'La cantidad supera las existencias de la ubicación elegida o no es un entero positivo.';
  return '';
}

@Component({
  selector: 'app-ubicacion-salida', standalone: true, imports: [CommonModule, FormsModule],
  template: `<label class="form-label small d-block">Retirar de *
    <select class="form-select form-select-sm" [ngModel]="formulario.ubicacion_salida || null" [ngModelOptions]="{standalone: true}" (ngModelChange)="seleccionar($event)">
      <option [ngValue]="null">Selecciona tienda, almacén o sin ubicar</option>
      <option *ngFor="let u of formulario._ubicaciones || []" [ngValue]="u" [disabled]="u.cantidad <= 0">
        {{ u.zona === 'tienda' ? 'Tienda' : u.zona === 'almacen' ? 'Almacén' : 'Sin ubicar' }} {{ u.estante }}{{ u.posicion }} · {{ u.cantidad }} unidades
      </option>
    </select></label>
    <small *ngIf="!(formulario._ubicaciones?.length)" class="text-danger">No hay ubicaciones disponibles. Actualiza el catálogo.</small>`,
})
export class UbicacionSalidaComponent {
  @Input({ required: true }) formulario: any = {};
  seleccionar(u: any) { this.formulario.ubicacion_salida = u; this.formulario.stock_max = u?.cantidad || 0; }
}
