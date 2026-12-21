import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnInit, Output, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { generarTicketPdf, TicketVenta } from '../../../core/utils/ticket-venta-pdf';
import { normalizarTelefonoWhatsApp } from '../whatsapp-cliente/whatsapp-cliente';

@Component({
  selector: 'app-compartir-ticket',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './compartir-ticket.html',
  styleUrl: './compartir-ticket.css',
})
export class CompartirTicketComponent implements OnInit, AfterViewInit {
  @Input({ required: true }) ticket!: TicketVenta;
  @Input() telefonoInicial = '';
  @Output() cerrar = new EventEmitter<void>();
  @ViewChild('dialogo', { static: true }) private dialogo!: ElementRef<HTMLDialogElement>;
  telefono = '';
  readonly archivo = signal<File | null>(null);
  readonly error = signal('');
  readonly aviso = signal('');
  readonly preparando = signal(false);
  readonly permiteCompartir = signal(false);

  ngOnInit(): void {
    this.telefono = this.telefonoInicial;
    void this.preparar();
  }

  ngAfterViewInit(): void { this.dialogo.nativeElement.showModal(); }

  async preparar(): Promise<void> {
    this.preparando.set(true);
    this.error.set('');
    try {
      const archivo = await generarTicketPdf(this.ticket);
      this.archivo.set(archivo);
      this.permiteCompartir.set(typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [archivo] }));
    } catch {
      this.error.set('No se pudo preparar el PDF. Inténtalo nuevamente.');
    } finally {
      this.preparando.set(false);
    }
  }

  get enlaceWhatsApp(): string | null {
    const telefono = normalizarTelefonoWhatsApp(this.telefono);
    return telefono ? `https://wa.me/${telefono}` : null;
  }

  async compartirArchivo(): Promise<void> {
    const archivo = this.archivo();
    if (!archivo || !this.permiteCompartir()) return;
    this.aviso.set('');
    try {
      await navigator.share({ files: [archivo] });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      this.aviso.set('No se pudo compartir desde el dispositivo. Descarga el PDF y adjúntalo en WhatsApp.');
      this.permiteCompartir.set(false);
    }
  }

  descargar(): void {
    const archivo = this.archivo();
    if (!archivo) return;
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = archivo.name;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    this.aviso.set('PDF descargado. Abre el chat y adjunta el archivo desde la carpeta de descargas.');
  }

  cerrarDialogo(): void { this.dialogo.nativeElement.close(); }
  alCerrar(): void { this.cerrar.emit(); }
}
