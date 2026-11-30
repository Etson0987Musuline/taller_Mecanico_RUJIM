import { AfterViewInit, ChangeDetectorRef, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { crearEtiqueta, ESTILO_ETIQUETAS, UbicacionRepuesto } from '../../../core/utils/etiqueta-repuesto';

@Component({
  selector: 'app-etiqueta-repuesto', standalone: true, imports: [CommonModule],
  template: `
    <div class="fondo-etiqueta" (click)="cerrar.emit()"></div>
    <section #dialogo class="dialogo-etiqueta" role="dialog" aria-modal="true" aria-labelledby="titulo-etiqueta" tabindex="-1" (keydown.tab)="mantenerFoco($event)">
      <header class="d-flex justify-content-between align-items-center gap-2 border-bottom p-3">
        <h5 id="titulo-etiqueta" class="mb-0">Etiqueta del repuesto</h5>
        <button type="button" class="btn-close" aria-label="Cerrar etiqueta" (click)="cerrar.emit()"></button>
      </header>
      <div class="contenido-etiqueta p-3">
        <p class="small text-muted">Código de barras: <strong>{{ repuesto.codigo_barra }}</strong>. Una etiqueta por ubicación con existencias.</p>
        <p *ngIf="error" class="alert alert-danger" role="alert">{{ error }}</p>
        <div #vista></div>
        <p class="small text-muted mt-3 mb-0">Imprime a escala 100 %. Si tu navegador no abre la impresión, descarga la etiqueta y abre el archivo en Chrome o Edge.</p>
      </div>
      <footer class="d-flex flex-wrap justify-content-end gap-2 border-top p-3">
        <button type="button" class="btn btn-secondary" (click)="cerrar.emit()">Cerrar</button>
        <button type="button" class="btn btn-outline-primary" [disabled]="!lista" (click)="descargar()">Descargar etiqueta</button>
        <button type="button" class="btn btn-warning" [disabled]="!lista" (click)="imprimir()">Imprimir etiqueta</button>
      </footer>
    </section>`,
  styles: [`
    .fondo-etiqueta{position:fixed;inset:0;background:#0008;z-index:1090}
    .dialogo-etiqueta{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:min(850px,calc(100% - 24px));max-height:92dvh;display:flex;flex-direction:column;background:white;border-radius:12px;z-index:1091;box-shadow:0 12px 45px #0005;color:#172033}
    .contenido-etiqueta{overflow:auto;min-height:0} header,footer{flex-shrink:0}
  `],
})
export class EtiquetaRepuestoComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) repuesto: any;
  @Output() cerrar = new EventEmitter<void>();
  @ViewChild('vista', { static: true }) vista!: ElementRef<HTMLElement>;
  @ViewChild('dialogo', { static: true }) dialogo!: ElementRef<HTMLElement>;
  lista = false;
  error = '';
  private focoAnterior = document.activeElement as HTMLElement | null;
  private contenido?: HTMLElement;
  private limpiarImpresion?: () => void;
  constructor(private cdr: ChangeDetectorRef) {}

  ngAfterViewInit() {
    try {
      const contenido = document.createElement('div'); contenido.className = 'etiquetas-rujim';
      const ubicaciones: UbicacionRepuesto[] = (this.repuesto.ubicaciones_stock || []).filter((u: UbicacionRepuesto) => u.cantidad > 0);
      for (const u of ubicaciones.length ? ubicaciones : [undefined]) contenido.appendChild(crearEtiqueta(document, this.repuesto, u));
      const estilo = document.createElement('style'); estilo.textContent = ESTILO_ETIQUETAS;
      this.vista.nativeElement.replaceChildren(estilo, contenido);
      this.contenido = contenido; this.lista = true;
    } catch {
      this.error = 'No se pudo generar el código de barras. Revisa que el producto tenga un código válido.';
    }
    this.dialogo.nativeElement.focus(); this.cdr.detectChanges();
  }

  @HostListener('document:keydown.escape') escapar() { this.cerrar.emit(); }
  mantenerFoco(event: Event) {
    const e = event as KeyboardEvent;
    const botones = Array.from(this.dialogo.nativeElement.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
    const primero = botones[0], ultimo = botones[botones.length - 1];
    if (e.shiftKey && (document.activeElement === primero || document.activeElement === this.dialogo.nativeElement)) { e.preventDefault(); ultimo?.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero?.focus(); }
  }

  imprimir() {
    if (!this.contenido) return;
    this.limpiarImpresion?.();
    const area = document.createElement('div'); area.id = 'rujim-etiquetas-impresion'; area.style.display = 'none';
    area.appendChild(this.contenido.cloneNode(true));
    const estilo = document.createElement('style');
    estilo.textContent = ESTILO_ETIQUETAS + '@media print{body > :not(#rujim-etiquetas-impresion){display:none!important}body > #rujim-etiquetas-impresion{display:block!important}html,body{height:auto!important;overflow:visible!important;background:white!important}}';
    document.head.appendChild(estilo); document.body.appendChild(area);
    const limpiar = () => { area.remove(); estilo.remove(); window.removeEventListener('afterprint', limpiar); };
    this.limpiarImpresion = limpiar;
    window.addEventListener('afterprint', limpiar, { once: true });
    try { window.print(); }
    catch { limpiar(); this.error = 'Este navegador no permite imprimir aquí. Usa Descargar etiqueta y abre el archivo en Chrome o Edge.'; }
  }

  descargar() {
    if (!this.contenido) return;
    const doc = document.implementation.createHTMLDocument('Etiqueta de repuesto · RUJIM');
    doc.documentElement.lang = 'es';
    const meta = doc.createElement('meta'); meta.setAttribute('charset', 'utf-8'); doc.head.prepend(meta);
    const estilo = doc.createElement('style'); estilo.textContent = ESTILO_ETIQUETAS; doc.head.appendChild(estilo);
    doc.body.appendChild(doc.importNode(this.contenido, true));
    const url = URL.createObjectURL(new Blob(['<!doctype html>\n' + doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }));
    const enlace = document.createElement('a'); enlace.href = url; enlace.download = `etiqueta-${String(this.repuesto.codigo_barra).replace(/[^a-zA-Z0-9-]/g, '_')}.html`;
    document.body.appendChild(enlace); enlace.click(); enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  ngOnDestroy() { this.limpiarImpresion?.(); if (this.focoAnterior?.isConnected) this.focoAnterior.focus(); }
}
