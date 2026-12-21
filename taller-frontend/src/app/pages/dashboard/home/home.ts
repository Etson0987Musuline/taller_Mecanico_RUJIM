import { EsqueletoCargaComponent } from '../../../shared/components/esqueleto-carga/esqueleto-carga';
import { WhatsappClienteComponent, OrdenContacto } from '../../../shared/components/whatsapp-cliente/whatsapp-cliente';
import { coincideRepuesto } from '../../../core/utils/busqueda-repuestos';
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { OrdenesService } from '../../../core/services/ordenes.service';
import { environment } from '../../../../environments/environment';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { escaparHtml } from '../../../core/utils/html-seguro';
import { Observable, finalize, tap } from 'rxjs';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [EsqueletoCargaComponent, CommonModule, RouterLink, FormsModule, WhatsappClienteComponent],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class HomeComponent implements OnInit {
  stats: any = null;
  cargando = true;
  refrescando = false;
  ordenesListas: any[] = [];
  ordenesAtrasadas: any[] = [];
  ordenesSinAsignar: any[] = [];
  errorPrioridades = false;
  cargandoPrioridades = true;
  repuestosCriticos: any[] = [];
  placaBusqueda = '';
  fechaActual = new Date();
  periodoReporte: 'semana' | 'mes' | 'dia' | 'rango' = 'semana';
  fechaReporteDesde = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
  fechaReporteHasta = this.fechaReporteDesde;
  reportePeriodo: any = null;
  cargandoReporte = false;
  errorReporte = '';

  // Catálogo y Precios de Productos en Vivo
  productos: any[] = [];
  productosFiltrados: any[] = [];
  cargandoProductos = false;
  busquedaProducto = '';
  categoriaSeleccionada = 'Todas';
  filtroStock: 'todos' | 'con-stock' | 'sin-stock' | 'critico' = 'todos';
  ordenProductos: 'nombre' | 'mayor-precio' | 'menor-precio' | 'mayor-stock' = 'mayor-precio';
  categorias: string[] = [];
  paginaProductos = 1;
  itemsPorPagina = 8;
  productoSeleccionadoModal: any = null;
  mostrarModalPrecio = false;
  mensajeToast = '';

  // Pestañas
  pestanaActividad: 'ordenes' | 'ventas' = 'ordenes';
  pestanaPeriodoVenta: 'dia' | 'mes' = 'dia';

  estadoConfig: any = {
    recibido:         { label: 'Recibido',           clase: 'badge bg-secondary' },
    diagnostico:      { label: 'En diagnóstico',     clase: 'badge bg-info text-dark' },
    en_reparacion:    { label: 'En reparación',      clase: 'badge bg-primary' },
    espera_repuestos: { label: 'Espera repuestos',   clase: 'badge bg-warning text-dark' },
    listo:            { label: 'Listo para retirar', clase: 'badge bg-success' },
    entregado:        { label: 'Entregado',          clase: 'badge bg-dark' },
    cancelado:        { label: 'Cancelado',          clase: 'badge bg-danger' },
  };

  constructor(
    private ordenesService: OrdenesService,
    private http: HttpClient,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.cargar();
    this.cargarListos();
    this.cargarStockCritico();
    this.cargarProductos();
    this.cargarReportePeriodo();
  }

  refrescarTodo() {
    if (this.refrescando) return;
    this.refrescando = true;
    this.fechaActual = new Date();
    let pendientes = 5;
    let fallos = 0;
    const finalizar = (ok: boolean) => {
      if (!ok) fallos++;
      if (--pendientes > 0) return;
      this.refrescando = false;
      this.mostrarToast(fallos ? 'Algunos datos no se pudieron actualizar. Intenta nuevamente.' : 'Datos actualizados');
      this.cdr.detectChanges();
    };
    this.cargar(finalizar);
    this.cargarListos(finalizar);
    this.cargarStockCritico(finalizar);
    this.cargarProductos(finalizar);
    this.cargarReportePeriodo(finalizar);
  }

  private observarCarga<T>(peticion: Observable<T>, finalizar?: (ok: boolean) => void): Observable<T> {
    let recibida = false;
    return peticion.pipe(tap(() => { recibida = true; }), finalize(() => finalizar?.(recibida)));
  }

  cargar(finalizar?: (ok: boolean) => void) {
    this.cargando = true;
    this.observarCarga(this.ordenesService.getEstadisticas(), finalizar).subscribe({
      next: (data) => {
        this.stats = data;
        this.cargando = false;
        this.recalcularFallbacks();
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  cargarReportePeriodo(finalizar?: (ok: boolean) => void) {
    this.cargandoReporte = true;
    this.errorReporte = '';
    const params: Record<string, string> = { periodo: this.periodoReporte };
    if (this.periodoReporte === 'dia') params['fecha'] = this.fechaReporteDesde;
    if (this.periodoReporte === 'rango') {
      params['desde'] = this.fechaReporteDesde;
      params['hasta'] = this.fechaReporteHasta;
    }
    this.observarCarga(this.http.get<any>(`${environment.apiUrl}/ordenes/reporte-periodo`, { params }), finalizar).subscribe({
      next: data => {
        this.reportePeriodo = data;
        this.cargandoReporte = false;
        this.cdr.detectChanges();
      },
      error: err => {
        this.errorReporte = err.error?.mensaje || 'No se pudo cargar el reporte.';
        this.cargandoReporte = false;
        this.cdr.detectChanges();
      }
    });
  }

  seleccionarPeriodoReporte(periodo: 'semana' | 'mes' | 'dia' | 'rango') {
    if (this.periodoReporte === periodo && (periodo === 'semana' || periodo === 'mes') && this.reportePeriodo) return;
    this.periodoReporte = periodo;
    this.errorReporte = '';
    if (periodo === 'dia') this.fechaReporteHasta = this.fechaReporteDesde;
    if (periodo === 'semana' || periodo === 'mes') this.cargarReportePeriodo();
    else this.reportePeriodo = null;
  }

  aplicarFechasReporte() {
    if (!this.fechaReporteDesde || (this.periodoReporte === 'rango' && !this.fechaReporteHasta)) {
      this.errorReporte = 'Selecciona las fechas que deseas consultar.';
      return;
    }
    if (this.periodoReporte === 'rango' && this.fechaReporteDesde > this.fechaReporteHasta) {
      this.errorReporte = 'La fecha inicial no puede ser posterior a la fecha final.';
      return;
    }
    this.errorReporte = '';
    this.cargarReportePeriodo();
  }

  marcarFechasReportePendientes() {
    this.reportePeriodo = null;
    this.errorReporte = '';
  }

  getNombrePeriodoReporte(): string {
    return ({ semana: 'Semanal', mes: 'Mensual', dia: 'Diario', rango: 'Por fechas' } as const)[this.reportePeriodo?.periodo as 'semana' | 'mes' | 'dia' | 'rango'] || 'Personalizado';
  }

  getMaxReporteDia(): number {
    return Math.max(1, ...(this.reportePeriodo?.porDia || []).map((d: any) => Number(d.taller) + Number(d.mostrador)));
  }

  descargarReporteExcel() {
    if (!this.reportePeriodo) return;
    const r = this.reportePeriodo;
    const libro = XLSX.utils.book_new();
    const resumen = [
      ['REPORTE RUJIM', this.getNombrePeriodoReporte()],
      ['Período', `${r.desde} a ${r.hasta}`],
      [], ['RESUMEN DE VENTAS', 'Monto (S/)'],
      ['Taller', r.ventas.taller], ['Mostrador', r.ventas.mostrador], ['Total', r.ventas.total],
      ['Transacciones', r.ventas.transacciones], ['Vehículos con mantenimiento completado', r.totalVehiculos],
    ];
    XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(resumen), 'Resumen');
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet((r.porDia || []).map((d: any) => ({ Fecha: d.fecha, 'Taller (S/)': d.taller, 'Mostrador (S/)': d.mostrador, 'Total (S/)': d.taller + d.mostrador }))), 'Ventas por día');
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet((r.vehiculos || []).map((v: any) => ({ Placa: v.placa || '', Vehículo: v.vehiculo || '', 'N° de orden': v.codigo || '', Estado: v.estado || '', 'Fecha de ingreso': v.fecha_ingreso || '' }))), 'Vehículos atendidos');
    const buffer = XLSX.write(libro, { bookType: 'xlsx', type: 'array' });
    saveAs(new Blob([buffer], { type: 'application/octet-stream' }), `reporte_${r.periodo}_${r.desde}_${r.hasta}.xlsx`);
  }

  descargarReportePdf() {
    if (!this.reportePeriodo) return;
    const r = this.reportePeriodo;
    const dinero = (n: number) => `S/ ${Number(n || 0).toFixed(2)}`;
    const filasVentas = (r.porDia || []).map((d: any) => `<tr><td>${escaparHtml(d.fecha)}</td><td>${dinero(d.taller)}</td><td>${dinero(d.mostrador)}</td><td>${dinero(d.taller + d.mostrador)}</td></tr>`).join('');
    const filasVehiculos = (r.vehiculos || []).map((v: any) => `<tr><td>${escaparHtml(v.placa || '—')}</td><td>${escaparHtml(v.vehiculo || '—')}</td><td>${escaparHtml(v.codigo || '—')}</td><td>${escaparHtml(v.estado || '—')}</td><td>${escaparHtml(String(v.fecha_ingreso || '').slice(0, 10))}</td></tr>`).join('');
    const tituloPeriodo = this.getNombrePeriodoReporte();
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Reporte ${tituloPeriodo} RUJIM</title><style>
      @page{size:A4;margin:16mm}body{font:12px Arial,sans-serif;color:#172033}h1{font-size:21px;margin:0 0 5px}h2{font-size:15px;margin:22px 0 8px}.muted{color:#64748b}.cards{display:flex;gap:12px;margin:18px 0}.card{flex:1;border:1px solid #dbe3ef;border-radius:8px;padding:12px}.card strong{display:block;font-size:17px;margin-top:6px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{text-align:left;border-bottom:1px solid #dbe3ef;padding:7px}th{background:#f1f5f9}footer{margin-top:24px;color:#64748b;font-size:10px}@media print{tr{page-break-inside:avoid}}
      </style></head><body><h1>Taller Mecánico RUJIM</h1><div class="muted">Reporte ${tituloPeriodo} · ${escaparHtml(r.desde)} al ${escaparHtml(r.hasta)}</div>
      <div class="cards"><div class="card">Ventas totales<strong>${dinero(r.ventas.total)}</strong></div><div class="card">Taller<strong>${dinero(r.ventas.taller)}</strong></div><div class="card">Mostrador<strong>${dinero(r.ventas.mostrador)}</strong></div><div class="card">Vehículos atendidos<strong>${Number(r.totalVehiculos || 0)}</strong></div></div>
      <h2>Ventas por día</h2><table><thead><tr><th>Fecha</th><th>Taller</th><th>Mostrador</th><th>Total</th></tr></thead><tbody>${filasVentas || '<tr><td colspan="4">Sin ventas en el período</td></tr>'}</tbody></table>
      <h2>Vehículos con mantenimiento completado</h2><table><thead><tr><th>Placa</th><th>Vehículo</th><th>Orden</th><th>Estado</th><th>Fecha de ingreso</th></tr></thead><tbody>${filasVehiculos || '<tr><td colspan="5">Sin mantenimientos completados en el período</td></tr>'}</tbody></table><footer>Generado desde el panel de control RUJIM.</footer></body></html>`;
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-10000px;top:0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    if (!doc) { iframe.remove(); this.mostrarToast('No se pudo preparar el PDF.'); return; }
    let impresionIniciada = false;
    doc.open(); doc.write(html); doc.close();
    const imprimir = () => {
      if (impresionIniciada) return;
      impresionIniciada = true;
      try {
        iframe.contentWindow?.addEventListener('afterprint', () => iframe.remove(), { once: true });
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 60000);
      } catch { iframe.remove(); this.mostrarToast('No se pudo abrir la impresión del reporte.'); }
    };
    iframe.onload = () => setTimeout(imprimir, 150);
    setTimeout(() => { if (iframe.isConnected) imprimir(); }, 500);
  }

  cargarListos(finalizar?: (ok: boolean) => void) {
    this.cargandoPrioridades = true;
    this.observarCarga(this.ordenesService.getAll(), finalizar).subscribe({
      next: (data) => {
        const ordenes = data || [];
        const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const activas = ordenes.filter(o => !['entregado', 'cancelado'].includes(o.estado));
        this.ordenesListas = ordenes.filter(o => o.estado === 'listo');
        this.ordenesAtrasadas = activas.filter(o => o.estado !== 'listo' && o.fecha_estimada && String(o.fecha_estimada).slice(0, 10) < hoy);
        this.ordenesSinAsignar = activas.filter(o => o.estado !== 'listo' && !o.mecanico_id && !o.mecanico);
        this.errorPrioridades = false;
        this.cargandoPrioridades = false;
        this.cdr.detectChanges();
      },
      error: () => { this.cargandoPrioridades = false; this.errorPrioridades = true; this.cdr.detectChanges(); }
    });
  }

  cargarStockCritico(finalizar?: (ok: boolean) => void) {
    this.observarCarga(this.http.get<any[]>(`${environment.apiUrl}/repuestos/stock-bajo`), finalizar).subscribe({
      next: (data) => {
        this.repuestosCriticos = (data || []).slice(0, 6);
        this.cdr.detectChanges();
      },
      error: () => {}
    });
  }

  cargarProductos(finalizar?: (ok: boolean) => void) {
    this.cargandoProductos = true;
    this.observarCarga(this.http.get<any[]>(`${environment.apiUrl}/repuestos`), finalizar).subscribe({
      next: (data) => {
        this.productos = (data || []).filter(p => p.activo !== false);

        // Extraer categorías únicas
        const catSet = new Set<string>();
        this.productos.forEach(p => {
          if (p.categoria && p.categoria.trim()) {
            catSet.add(p.categoria.trim());
          }
        });
        this.categorias = Array.from(catSet).sort();

        this.filtrarProductos();
        this.recalcularFallbacks();
        this.cargandoProductos = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoProductos = false;
        this.cdr.detectChanges();
      }
    });
  }

  recalcularFallbacks() {
    if (!this.stats) return;

    // Si el backend no envió ventaDiaria (ej. versión previa)
    if (!this.stats.ventaDiaria) {
      this.stats.ventaDiaria = {
        total: 0,
        taller: 0,
        mostrador: 0,
        cantidad: 0,
        cantTaller: 0,
        cantMostrador: 0
      };
    }

    // Si el backend no envió ventaMensual
    if (!this.stats.ventaMensual) {
      const mes = this.stats.ingresosMes || 0;
      this.stats.ventaMensual = {
        total: mes,
        taller: mes,
        mostrador: 0,
        cantidad: 0,
        ticketPromedio: mes
      };
    }

    // Si el backend no envió inventario y tenemos los productos
    if (!this.stats.inventario && this.productos.length > 0) {
      let vVenta = 0;
      let vCosto = 0;
      let sinStock = 0;
      let critico = 0;
      for (const r of this.productos) {
        const s = r.stock || 0;
        const pv = parseFloat(r.precio_venta) || 0;
        const pc = parseFloat(r.precio_compra) || 0;
        if (s <= 0) {
          sinStock++;
        } else {
          vVenta += s * pv;
          vCosto += s * pc;
          if (s <= (r.stock_minimo || 5)) critico++;
        }
      }
      this.stats.inventario = {
        totalProductos: this.productos.length,
        valorInventarioVenta: Math.round(vVenta * 100) / 100,
        valorInventarioCosto: Math.round(vCosto * 100) / 100,
        margenPotencial: Math.round((vVenta - vCosto) * 100) / 100,
        sinStock,
        critico,
        conStock: this.productos.length - sinStock
      };
    }
  }

  filtrarProductos() {
    const q = (this.busquedaProducto || '').trim().toLowerCase();
    const cat = this.categoriaSeleccionada;
    const stockFiltro = this.filtroStock;

    let res = this.productos.filter(p => {
      // Búsqueda por texto
      const coincideTexto = coincideRepuesto(p, q);

      // Búsqueda por categoría
      const coincideCat = cat === 'Todas' || p.categoria === cat;

      // Búsqueda por stock
      let coincideStock = true;
      const s = p.stock || 0;
      const sMin = p.stock_minimo || 5;
      if (stockFiltro === 'con-stock') coincideStock = s > 0;
      else if (stockFiltro === 'sin-stock') coincideStock = s <= 0;
      else if (stockFiltro === 'critico') coincideStock = s > 0 && s <= sMin;

      return coincideTexto && coincideCat && coincideStock;
    });

    // Ordenamiento
    if (this.ordenProductos === 'mayor-precio') {
      res.sort((a, b) => (parseFloat(b.precio_venta) || 0) - (parseFloat(a.precio_venta) || 0));
    } else if (this.ordenProductos === 'menor-precio') {
      res.sort((a, b) => (parseFloat(a.precio_venta) || 0) - (parseFloat(b.precio_venta) || 0));
    } else if (this.ordenProductos === 'mayor-stock') {
      res.sort((a, b) => (b.stock || 0) - (a.stock || 0));
    } else if (this.ordenProductos === 'nombre') {
      res.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));
    }

    this.productosFiltrados = res;
    this.paginaProductos = 1;
    this.cdr.detectChanges();
  }

  get productosPaginados(): any[] {
    const start = (this.paginaProductos - 1) * this.itemsPorPagina;
    return this.productosFiltrados.slice(start, start + this.itemsPorPagina);
  }

  get totalPaginas(): number {
    return Math.ceil(this.productosFiltrados.length / this.itemsPorPagina) || 1;
  }

  cambiarPagina(nuevaPagina: number) {
    if (nuevaPagina >= 1 && nuevaPagina <= this.totalPaginas) {
      this.paginaProductos = nuevaPagina;
      this.cdr.detectChanges();
    }
  }

  limpiarBusqueda() {
    this.busquedaProducto = '';
    this.categoriaSeleccionada = 'Todas';
    this.filtroStock = 'todos';
    this.filtrarProductos();
  }

  copiarPrecio(p: any) {
    const precio = parseFloat(p.precio_venta || 0).toFixed(2);
    const moneda = p.moneda === 'USD' ? '$' : 'S/';
    const texto = `${p.nombre} (Cód: ${p.codigo || '—'}) - Precio: ${moneda} ${precio}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(texto).then(() => {
        this.mostrarToast(`¡Precio copiado! ${p.nombre}: ${moneda} ${precio}`);
      }).catch(() => {
        this.mostrarToast(`${moneda} ${precio}`);
      });
    } else {
      this.mostrarToast(`${moneda} ${precio}`);
    }
  }

  verDetallePrecios(p: any) {
    this.productoSeleccionadoModal = p;
    this.mostrarModalPrecio = true;
    this.cdr.detectChanges();
  }

  cerrarModalPrecio() {
    this.mostrarModalPrecio = false;
    this.productoSeleccionadoModal = null;
    this.cdr.detectChanges();
  }

  mostrarToast(msg: string) {
    this.mensajeToast = msg;
    this.cdr.detectChanges();
    setTimeout(() => {
      this.mensajeToast = '';
      this.cdr.detectChanges();
    }, 2800);
  }

  getMargen(p: any): { monto: number, porcentaje: number } {
    const venta = parseFloat(p?.precio_venta) || 0;
    const compra = parseFloat(p?.precio_compra) || 0;
    const monto = venta - compra;
    const porcentaje = compra > 0 ? ((monto / compra) * 100) : (venta > 0 ? 100 : 0);
    return {
      monto: Math.round(monto * 100) / 100,
      porcentaje: Math.round(porcentaje)
    };
  }

  getMax7Dias(): number {
    if (!this.stats?.ultimos7Dias || this.stats.ultimos7Dias.length === 0) return 100;
    const max = Math.max(...this.stats.ultimos7Dias.map((d: any) => d.total || 0));
    return max > 0 ? max : 100;
  }

  getBarHeight(total: number): number {
    const max = this.getMax7Dias();
    if (!total || total <= 0) return 6; // barra mínima para estética
    const pct = (total / max) * 100;
    return Math.max(pct, 10);
  }

  getTotalMetodos(): number {
    if (!this.stats?.metodosPago) return 0;
    const m = this.stats.metodosPago;
    return (m.efectivo || 0) + (m.yape || 0) + (m.plin || 0) + (m.tarjeta || 0) + (m.transferencia || 0);
  }

  getPctMetodo(monto: number): number {
    const total = this.getTotalMetodos();
    if (total <= 0) return 0;
    return Math.round(((monto || 0) / total) * 100);
  }

  ordenWhatsApp: OrdenContacto | null = null;

  notificarWhatsApp(o: OrdenContacto) {
    this.ordenWhatsApp = o;
  }

  consultarPlaca() {
    const p = this.placaBusqueda.trim();
    if (!p) return;
    this.router.navigate(['/dashboard/ordenes'], { queryParams: { q: p } });
  }

  getBadge(estado: string) {
    return this.estadoConfig[estado] || { label: estado, clase: 'badge bg-secondary' };
  }
}
