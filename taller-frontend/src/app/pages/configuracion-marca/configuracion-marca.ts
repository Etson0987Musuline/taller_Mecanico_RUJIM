import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BrandingService } from '../../core/services/branding.service';

@Component({
  selector: 'app-configuracion-marca',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './configuracion-marca.html',
  styleUrl: './configuracion-marca.css'
})
export class ConfiguracionMarcaComponent implements OnDestroy {
  readonly branding = inject(BrandingService);
  private readonly cdr = inject(ChangeDetectorRef);
  archivo: File | null = null;
  vistaPrevia = '';
  guardando = false;
  restaurando = false;
  error = '';
  exito = '';

  seleccionarArchivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    this.error = '';
    this.exito = '';
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
      this.limpiarSeleccion(input);
      this.error = 'Elige una imagen JPG, PNG o WEBP.';
      return;
    }
    if (archivo.size > 3 * 1024 * 1024) {
      this.limpiarSeleccion(input);
      this.error = 'La imagen supera el máximo de 3 MB.';
      return;
    }
    this.liberarVistaPrevia();
    this.archivo = archivo;
    this.vistaPrevia = URL.createObjectURL(archivo);
  }

  guardarLogo(input: HTMLInputElement): void {
    if (!this.archivo || this.guardando) return;
    this.guardando = true;
    this.error = '';
    this.exito = '';
    this.branding.subirLogo(this.archivo).subscribe({
      next: () => {
        this.guardando = false;
        this.exito = 'Logo actualizado. Ya se muestra en la página pública y en el panel.';
        this.liberarVistaPrevia();
        this.archivo = null;
        input.value = '';
        this.cdr.detectChanges();
      },
      error: err => {
        this.guardando = false;
        this.error = err.error?.mensaje || 'No se pudo guardar el logo. Inténtalo nuevamente.';
        this.cdr.detectChanges();
      }
    });
  }

  restaurarLogo(input: HTMLInputElement): void {
    if (this.restaurando || !window.confirm('¿Restaurar el logo original de RUJIM en toda la página?')) return;
    this.restaurando = true;
    this.error = '';
    this.exito = '';
    this.branding.restaurarLogo().subscribe({
      next: () => {
        this.restaurando = false;
        this.limpiarSeleccion(input);
        this.exito = 'Se restauró el logo original de RUJIM.';
        this.cdr.detectChanges();
      },
      error: err => {
        this.restaurando = false;
        this.error = err.error?.mensaje || 'No se pudo restaurar el logo original.';
        this.cdr.detectChanges();
      }
    });
  }

  limpiarSeleccion(input?: HTMLInputElement): void {
    this.liberarVistaPrevia();
    this.archivo = null;
    if (input) input.value = '';
  }

  private liberarVistaPrevia(): void {
    if (this.vistaPrevia.startsWith('blob:')) URL.revokeObjectURL(this.vistaPrevia);
    this.vistaPrevia = '';
  }

  ngOnDestroy(): void { this.liberarVistaPrevia(); }
}
