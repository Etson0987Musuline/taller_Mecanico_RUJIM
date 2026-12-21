import { Component, Input, OnChanges } from '@angular/core';

@Component({
  selector: 'app-esqueleto-carga',
  standalone: true,
  templateUrl: './esqueleto-carga.html',
  styleUrl: './esqueleto-carga.css'
})
export class EsqueletoCargaComponent implements OnChanges {
  @Input() tipo: 'filas' | 'tarjetas' | 'panel' = 'filas';
  @Input() cantidad = 4;
  @Input() etiqueta = 'Cargando información';
  elementos = [0, 1, 2, 3];

  ngOnChanges(): void {
    this.elementos = Array.from({ length: Math.max(1, Math.min(8, Math.floor(Number(this.cantidad) || 4))) }, (_, i) => i);
  }
}
