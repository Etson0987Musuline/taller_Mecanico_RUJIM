import { EsqueletoCargaComponent } from '../../shared/components/esqueleto-carga/esqueleto-carga';
import { UbicacionSalidaComponent, validarSalida } from '../../shared/components/ubicacion-salida/ubicacion-salida';
import { Component, OnInit, ChangeDetectorRef, ElementRef, ViewChild, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VentasService } from '../../core/services/ventas.service';
import { HttpClient } from '@angular/common/http';
import { RolService } from '../../core/services/rol.service';
import { environment } from '../../../environments/environment';
import { buscarRepuestos } from '../../core/utils/busqueda-repuestos';
import { escaparHtml } from '../../core/utils/html-seguro';
import { imprimirDocumento } from '../../core/utils/imprimir-documento';
import { normalizarTelefonoWhatsApp } from '../../shared/components/whatsapp-cliente/whatsapp-cliente';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-ventas',
  standalone: true,
  imports: [EsqueletoCargaComponent, UbicacionSalidaComponent, CommonModule, FormsModule],
  templateUrl: './ventas.html',
  styleUrl: './ventas.css'
})
export class VentasComponent implements OnInit {
  private static catalogoCache: any[] | null = null;
  private static catalogoCacheActualizado = 0;
  private static readonly CACHE_CATALOGO_MS = 20_000;

  @ViewChild('inputBusqueda') inputBusqueda!: ElementRef;
  @ViewChild('contenedorBusqueda') contenedorBusqueda!: ElementRef;
  @ViewChild('inputCodigo') inputCodigo!: ElementRef;

  vista: 'carrito' | 'historial' = 'carrito';

  // Catálogo
  todosProductos:    any[] = [];
  productosMostrados:any[] = [];
  busqueda           = '';
  categoriaActiva    = 'Todas';
  categorias:        string[] = [];
  yaBusco            = false;
  mostrarCategorias  = false;
  cargandoProductos  = false;
  errorCatalogo      = '';
  mostrarProductoExterno = false;
  productoExternoForm: any = {};
  errorProductoExterno = '';

  // Carrito
  carrito:      any[] = [];
  clienteNombre = '';
  clienteDni    = '';
  clienteTelefono = '';
  metodoPago    = 'efectivo';
  incluirIGV    = true;
  metodos       = ['efectivo','tarjeta','transferencia','yape','plin'];
  procesando    = false;
  errorVenta    = '';
  productoError = '';
  avisoBusquedaCodigo = '';
  cantidadesProducto: Record<string, number> = {};

  // Código de barras
  codigoBarra = '';

  // Resultado venta
  ventaExitosa: any = null;

  // Historial
  ventas:           any[] = [];
  ventasFiltradas:  any[] = [];
  busquedaHistorial = '';
  cargandoHistorial = false;
  ventaDetalle:     any   = null;
  mostrarDetalle    = false;
  telefonoHistorial = '';

  private urlBase = environment.apiUrl.replace('/api', '');
  private urlRep  = `${environment.apiUrl}/repuestos`;

  constructor(
    private ventasService: VentasService,
    private http: HttpClient,
    public cdr: ChangeDetectorRef,
    public rol: RolService,
    private router: Router
  ) {}

  ngOnInit() {
    this.yaBusco = true;
    this.cargarProductos();
  }

  @HostListener('document:click', ['$event'])
  onClickFuera(event: MouseEvent) {
    if (this.mostrarCategorias && this.contenedorBusqueda &&
        !this.contenedorBusqueda.nativeElement.contains(event.target)) {
      this.mostrarCategorias = false;
    }
  }

  // ── Imagen ──
  getImagenUrl(imagen: string | null) {
    if (!imagen) return null;
    return `${this.urlBase}${imagen}`;
  }

  // ── Catálogo ──
  cargarProductos(forzar = false) {
    this.errorCatalogo = '';
    const cache = VentasComponent.catalogoCache;
    const edadCache = Date.now() - VentasComponent.catalogoCacheActualizado;
    if (cache !== null) {
      this.aplicarCatalogo(cache);
      this.cargandoProductos = forzar || edadCache >= VentasComponent.CACHE_CATALOGO_MS;
      if (!forzar && edadCache < VentasComponent.CACHE_CATALOGO_MS) {
        this.cargandoProductos = false;
        this.cdr.detectChanges();
        return;
      }
    } else {
      this.cargandoProductos = true;
    }

    this.http.get<any[]>(this.urlRep).subscribe({
      next: (data) => {
        VentasComponent.catalogoCache = Array.isArray(data) ? data : [];
        VentasComponent.catalogoCacheActualizado = Date.now();
        this.aplicarCatalogo(VentasComponent.catalogoCache);
        this.cargandoProductos = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.cargandoProductos = false;
        if (!this.todosProductos.length) {
          this.errorCatalogo = err.error?.mensaje || 'No se pudo cargar el catálogo. Verifica tu conexión e inténtalo nuevamente.';
        }
        this.cdr.detectChanges();
      }
    });
  }

  private aplicarCatalogo(data: any[]) {
    this.todosProductos = data;
    this.todosProductos.forEach(p => {
      if (this.cantidadesProducto[p.id] == null) this.cantidadesProducto[p.id] = 1;
    });
    this.categorias = ['Todas', ...new Set(
      this.todosProductos.map(p => p.categoria?.trim()).filter(Boolean)
    )];
    if (this.yaBusco) this.buscar();
  }

  buscar() {
    const q = this.busqueda.trim().toLowerCase();
    this.yaBusco  = true;
    let resultado = this.todosProductos;
    if (this.categoriaActiva !== 'Todas')
      resultado = resultado.filter(p => p.categoria?.trim() === this.categoriaActiva);
    if (q)
      resultado = buscarRepuestos(resultado, q);
    this.productosMostrados = resultado.slice(0, 20);
    this.cdr.detectChanges();
  }

  filtrarPorCategoria(cat: string) {
    this.categoriaActiva = cat;
    this.mostrarCategorias = false;
    this.buscar();
  }

  alternarCategorias(event: MouseEvent) {
    event.stopPropagation();
    this.mostrarCategorias = !this.mostrarCategorias;
  }

  cantidadElegida(producto: any): number {
    const cantidad = Number(this.cantidadesProducto[producto.id] || 1);
    return Math.max(1, Math.min(Number(producto.stock) || 1, Math.floor(cantidad)));
  }

  abrirEdicionCompleta(producto: any, event?: Event) {
    event?.stopPropagation();
    if (!this.rol.isAdmin()) return;
    this.router.navigate(['/dashboard/repuestos'], { queryParams: { editar: producto.id } });
  }

  limpiarBusqueda() {
    this.busqueda          = '';
    this.yaBusco           = true;
    this.avisoBusquedaCodigo = '';
    this.buscar();
  }

  abrirProductoExterno(nombreBuscado = '') {
    this.productoExternoForm = { nombre: nombreBuscado.trim(), descripcion: '', proveedor: '', precio_compra: 0, precio_venta: 0, cantidad: 1 };
    this.mostrarProductoExterno = true;
    this.errorProductoExterno = '';
  }

  agregarProductoExterno() {
    const f = this.productoExternoForm;
    const nombre = String(f.nombre || '').trim();
    const proveedor = String(f.proveedor || '').trim();
    const costo = Number(f.precio_compra);
    const precio = Number(f.precio_venta);
    const cantidad = Number(f.cantidad);
    if (!nombre || nombre.length > 150 || !proveedor || proveedor.length > 150 || String(f.descripcion || '').trim().length > 1000 || !Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 10000 || !Number.isFinite(costo) || costo < 0 || costo > 1000000 || !Number.isFinite(precio) || precio <= 0 || precio > 1000000 || precio < costo) {
      this.errorProductoExterno = 'Completa el producto y proveedor. La cantidad debe ser entera y el precio de venta debe cubrir el costo.';
      return;
    }
    this.carrito.push({
      es_externo: true, repuesto_id: null, nombre, descripcion: String(f.descripcion || '').trim(),
      proveedor_externo: proveedor, codigo: 'ENCARGO', categoria: 'Producto externo', imagen: null,
      precio_compra: costo, precio_unitario: precio, cantidad, stock_max: 10000,
      descuento: 0, mostrarDescuento: false, _ubicaciones: [], ubicacion_salida: null,
    });
    this.mostrarProductoExterno = false;
    this.errorProductoExterno = '';
    this.cdr.detectChanges();
  }

  // ── Código de barras ──
  onCodigoKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') this.buscarPorCodigo();
  }

  buscarPorCodigo() {
    const codigo = this.codigoBarra.trim();
    if (!codigo) return;
    this.productoError = '';
    this.avisoBusquedaCodigo = '';
    this.ventasService.buscarPorCodigo(codigo).subscribe({
      next: (producto) => {
        this.agregarAlCarrito(producto);
        this.codigoBarra = '';
        this.cdr.detectChanges();
        setTimeout(() => this.inputCodigo?.nativeElement.focus(), 100);
      },
      error: (err) => {
        this.codigoBarra   = '';
        if (err.status === 404 || err.status === 409) {
          const coincidencias = buscarRepuestos(this.todosProductos, codigo);
          if (coincidencias.length) {
            this.busqueda = codigo;
            this.categoriaActiva = 'Todas';
            this.productosMostrados = coincidencias.slice(0, 20);
            this.yaBusco = true;
            this.avisoBusquedaCodigo = `No encontré un código exacto. Estas son las coincidencias para “${codigo}”; elige el producto correcto.`;
            this.cdr.detectChanges();
            setTimeout(() => this.inputBusqueda?.nativeElement.focus(), 100);
            return;
          }
        }
        this.productoError = err.error?.mensaje || `No se pudo buscar: ${codigo}`;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Carrito ──
  agregarAlCarrito(producto: any, cantidad = 1) {
    if (producto.stock <= 0) {
      this.productoError = `Sin existencias: ${producto.nombre}`; return;
    }
    this.carrito.push({
      repuesto_id: producto.id, nombre: producto.nombre,
      codigo: producto.codigo_barra || producto.codigo, categoria: producto.categoria,
      imagen: producto.imagen || null, precio_unitario: producto.precio_venta,
      precio_compra: producto.precio_compra, cantidad: 1, stock_max: producto.stock,
      descuento: 0, mostrarDescuento: false,
      _ubicaciones: producto.ubicaciones_stock || [], ubicacion_salida: null,
    });
    const item = this.carrito[this.carrito.length - 1];
    item.cantidad = Math.max(1, Math.min(Number(producto.stock) || 1, Math.floor(Number(cantidad) || 1)));
    this.productoError = '';
    this.cdr.detectChanges();
  }

  quitarItem(index: number) {
    this.carrito.splice(index, 1);
    this.cdr.detectChanges();
  }

  cambiarCantidad(item: any, delta: number) {
    item.cantidad += delta;
    if (item.cantidad < 1)              item.cantidad = 1;
    if (item.cantidad > item.stock_max) item.cantidad = item.stock_max;
    this.cdr.detectChanges();
  }

  toggleDescuento(item: any) {
    item.mostrarDescuento = !item.mostrarDescuento;
    if (!item.mostrarDescuento) item.descuento = 0;
    this.cdr.detectChanges();
  }

  precioConDescuento(item: any) {
    const d = parseFloat(item.descuento) || 0;
    return Math.max(0, parseFloat(item.precio_unitario) - d);
  }

  totalItem(item: any) {
    return this.precioConDescuento(item) * item.cantidad;
  }

  stockCritico(item: any) {
    if (item.es_externo) return false;
    return item.cantidad >= item.stock_max * 0.8;
  }

  get subtotal()   { return this.carrito.reduce((a, i) => a + this.totalItem(i), 0); }
  get igv()        { return this.incluirIGV ? Math.round(this.subtotal * 0.18 * 100) / 100 : 0; }
  get total()      { return Math.round((this.subtotal + this.igv) * 100) / 100; }
  get totalItems() { return this.carrito.reduce((a, i) => a + i.cantidad, 0); }
  get hayDescuentos() {
    return this.carrito.some(i => (parseFloat(i.descuento) || 0) > 0);
  }
  get totalDescuentos() {
    return this.carrito.reduce((a, i) => a + ((parseFloat(i.descuento) || 0) * i.cantidad), 0);
  }

  limpiarCarrito() {
    this.carrito       = [];
    this.clienteNombre = '';
    this.clienteDni    = '';
    this.clienteTelefono = '';
    this.metodoPago    = 'efectivo';
    this.incluirIGV    = true;
    this.productoError = '';
    this.ventaExitosa  = null;
    this.cdr.detectChanges();
  }

  procesarVenta() {
    this.errorVenta = '';
    if (this.carrito.length === 0) {
      this.errorVenta = 'Agrega al menos un producto antes de confirmar la venta.';
      return;
    }
    const errorUbicacion = this.carrito.filter(i => !i.es_externo).map(validarSalida).find(Boolean);
    if (errorUbicacion) {
      this.errorVenta = errorUbicacion;
      this.cdr.detectChanges();
      return;
    }
    this.procesando = true;
    this.cdr.detectChanges();
    const payload = {
      cliente_nombre: this.clienteNombre || 'Cliente general',
      cliente_dni:    this.clienteDni,
      metodo_pago:    this.metodoPago,
      incluir_igv:    this.incluirIGV,
      items: this.carrito.map(i => ({
        es_externo: i.es_externo || false,
        repuesto_id:     i.repuesto_id,
        ubicacion_salida: i.ubicacion_salida,
        cantidad:        i.cantidad,
        precio_unitario: i.precio_unitario,
        precio_compra:   i.precio_compra,
        descuento:       parseFloat(i.descuento) || 0,
        nombre:          i.nombre,
        descripcion:     i.descripcion || '',
        proveedor_externo: i.proveedor_externo || '',
        codigo:          i.codigo
      }))
    };
    this.ventasService.create(payload).pipe(timeout({ first: 30000 })).subscribe({
      next: (res) => {
        this.ventaExitosa = {
          ...res,
          cliente:         this.clienteNombre || 'Cliente general',
          dni:             this.clienteDni,
          telefono:        this.clienteTelefono,
          metodo:          this.metodoPago,
          items:           [...this.carrito],
          subtotal:        Number(res.subtotal ?? this.subtotal),
          igv:             Number(res.igv ?? this.igv),
          incluye_igv:     res.incluye_igv ?? this.incluirIGV,
          total:           Number(res.total ?? this.total),
          totalDescuentos: this.totalDescuentos,
          fecha:           new Date()
        };
        this.procesando = false;
        this.carrito    = [];
        for (const item of this.ventaExitosa.items) {
          if (item.es_externo) continue;
          const producto = this.todosProductos.find(p => String(p.id) === String(item.repuesto_id));
          if (producto) producto.stock = Math.max(0, Number(producto.stock || 0) - Number(item.cantidad || 0));
        }
        VentasComponent.catalogoCache = this.todosProductos;
        VentasComponent.catalogoCacheActualizado = 0;
        this.cargarProductos(true);
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.procesando = false;
        this.errorVenta = err.name === 'TimeoutError'
          ? 'El servidor tardó demasiado en responder. Revisa el Historial antes de volver a confirmar para evitar registrar la venta dos veces.'
          : err.error?.mensaje || 'No se pudo confirmar la venta. Verifica tu conexión, las existencias y la ubicación elegida.';
        this.cdr.detectChanges();
      }
    });
  }

  get enlaceWhatsAppBoleta(): string | null {
    const venta = this.ventaExitosa;
    const telefono = normalizarTelefonoWhatsApp(this.clienteTelefono);
    if (!venta || !telefono) return null;
    const fecha = new Date(venta.fecha).toLocaleString('es-PE');
    const detalle = (venta.items || []).map((item: any) => {
      const precio = Math.max(0, Number(item.precio_unitario) - (Number(item.descuento) || 0));
      return `• ${item.cantidad} x ${item.nombre}: S/ ${(precio * Number(item.cantidad)).toFixed(2)}`;
    }).join('\n');
    const mensaje = [
      `Hola ${venta.cliente || 'cliente'}, gracias por tu compra en Taller RUJIM.`,
      `Comprobante: ${venta.numero || 'venta'}`,
      `Fecha: ${fecha}`,
      '',
      'Detalle:',
      detalle,
      '',
      `Subtotal: S/ ${Number(venta.subtotal || 0).toFixed(2)}`,
      `${venta.incluye_igv ? 'IGV (18%)' : 'IGV no aplicado'}: S/ ${Number(venta.igv || 0).toFixed(2)}`,
      `TOTAL: S/ ${Number(venta.total || 0).toFixed(2)}`,
      '',
      '¡Gracias por confiar en nosotros!'
    ].join('\n');
    return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
  }

  get telefonoBoletaInvalido(): boolean {
    return Boolean(this.ventaExitosa && this.clienteTelefono.trim() && !normalizarTelefonoWhatsApp(this.clienteTelefono));
  }

  imprimirBoleta() {
    const v    = this.ventaExitosa;
    if (!v) return;
    const fecha = new Date(v.fecha).toLocaleString('es-PE');
    const filas = v.items.map((i: any) => {
      const desc      = parseFloat(i.descuento) || 0;
      const precioFin = parseFloat(i.precio_unitario) - desc;
      const subtot    = precioFin * i.cantidad;
      return `
        <tr>
          <td>${escaparHtml(i.nombre)}${i.es_externo ? '<br><small style="color:#155e75">PRODUCTO EXTERNO</small>' : ''}${i.es_externo && i.proveedor_externo ? `<br><small style="color:#666">Proveedor: ${escaparHtml(i.proveedor_externo)}</small>` : ''}${i.es_externo && i.descripcion ? `<br><small style="color:#666">${escaparHtml(i.descripcion)}</small>` : ''}${desc > 0 ? `<br><small style="color:#666">Desc: -S/${desc.toFixed(2)}</small>` : ''}</td>
          <td style="text-align:center">${escaparHtml(i.cantidad)}</td>
          <td style="text-align:right">S/ ${precioFin.toFixed(2)}</td>
          <td style="text-align:right">S/ ${subtot.toFixed(2)}</td>
        </tr>`;
    }).join('');

    const html = `
      <!doctype html><html lang="es"><head><meta charset="utf-8"><title>Boleta ${escaparHtml(v.numero)}</title>
      <style>
        body { font-family:'Courier New',monospace; font-size:12px; width:300px; margin:0 auto; }
        h2   { text-align:center; margin:4px 0; font-size:14px; }
        p    { margin:2px 0; }
        table{ width:100%; border-collapse:collapse; margin:8px 0; }
        th   { border-bottom:1px solid #000; padding:2px; font-size:11px; }
        td   { padding:2px; font-size:11px; }
        .total-row { border-top:1px solid #000; font-weight:bold; }
        .center { text-align:center; } .right { text-align:right; }
        hr { border:none; border-top:1px dashed #000; }
      </style></head><body>
      <h2>TALLER MECÁNICO</h2>
      <p class="center">BOLETA DE VENTA ELECTRÓNICA</p>
      <p class="center"><strong>${escaparHtml(v.numero)}</strong></p>
      <hr>
      <p>Fecha: ${fecha}</p>
      <p>Cliente: ${escaparHtml(v.cliente)}</p>
      ${v.dni ? `<p>DNI: ${escaparHtml(v.dni)}</p>` : ''}
      <p>Pago: ${escaparHtml(String(v.metodo ?? '').toUpperCase())}</p>
      <hr>
      <table>
        <tr><th>Producto</th><th>Cant</th><th>P.Unit</th><th>Total</th></tr>
        ${filas}
        ${v.totalDescuentos > 0 ? `
        <tr>
          <td colspan="3" style="color:#e53e3e">Descuento total</td>
          <td class="right" style="color:#e53e3e">-S/ ${v.totalDescuentos.toFixed(2)}</td>
        </tr>` : ''}
        <tr class="total-row">
          <td colspan="3">Subtotal</td>
          <td class="right">S/ ${v.subtotal.toFixed(2)}</td>
        </tr>
        <tr>
          <td colspan="3">${v.incluye_igv ? 'IGV (18%)' : 'IGV no aplicado'}</td>
          <td class="right">S/ ${v.igv.toFixed(2)}</td>
        </tr>
        <tr>
          <td colspan="3"><strong>TOTAL</strong></td>
          <td class="right"><strong>S/ ${v.total.toFixed(2)}</strong></td>
        </tr>
      </table>
      <hr>
      <p class="center">¡Gracias por su compra!</p>
      <p class="center">Conserve su comprobante</p>
      </body></html>`;

    imprimirDocumento(html, `boleta-${v.numero}`);
  }

  // ── Historial ──
  cargarHistorial() {
    this.cargandoHistorial = true;
    this.ventasService.getAll().subscribe({
      next: (data) => {
        this.ventas            = data;
        this.ventasFiltradas   = data;
        this.cargandoHistorial = false;
        this.cdr.detectChanges();
      },
      error: () => { this.cargandoHistorial = false; this.cdr.detectChanges(); }
    });
  }

  filtrarHistorial() {
    const q = this.busquedaHistorial.toLowerCase();
    this.ventasFiltradas = this.ventas.filter(v =>
      v.numero?.toLowerCase().includes(q) ||
      v.cliente_nombre?.toLowerCase().includes(q) ||
      v.vendedor?.toLowerCase().includes(q)
    );
  }

  cambiarVista(v: 'carrito' | 'historial') {
    this.vista = v;
    if (v === 'historial') this.cargarHistorial();
  }

  verDetalle(venta: any) {
    this.telefonoHistorial = '';
    this.ventaDetalle = null;
    this.ventasService.getById(venta.id).subscribe({
      next: (data) => {
        this.ventaDetalle   = data;
        this.mostrarDetalle = true;
        this.cdr.detectChanges();
      }
    });
  }

  get enlaceWhatsAppHistorial(): string | null {
    const venta = this.ventaDetalle;
    const telefono = normalizarTelefonoWhatsApp(this.telefonoHistorial);
    if (!venta || !telefono) return null;
    const detalle = (venta.detalle || []).map((item: any) => {
      const cantidad = Number(item.cantidad) || 0;
      const importe = Number(item.subtotal ?? ((Number(item.precio_unitario) - (Number(item.descuento) || 0)) * cantidad));
      return `• ${cantidad} x ${item.producto || 'Producto'}: S/ ${importe.toFixed(2)}`;
    }).join('\n');
    const subtotal = Number(venta.subtotal ?? 0);
    const igv = Number(venta.igv ?? 0);
    const total = Number(venta.total ?? subtotal + igv);
    const incluyeIgv = venta.incluye_igv ?? igv > 0;
    const fecha = new Date(venta.created_at).toLocaleString('es-PE');
    const mensaje = [
      'PROFORMA DE VENTA · TALLER RUJIM',
      `N.º ${venta.numero || '—'}`,
      `Cliente: ${venta.cliente_nombre || 'Cliente general'}`,
      `Fecha: ${fecha}`,
      '',
      'Detalle:',
      detalle || 'Sin detalle de productos',
      '',
      `Subtotal: S/ ${subtotal.toFixed(2)}`,
      `${incluyeIgv ? 'IGV (18%)' : 'IGV no aplicado'}: S/ ${igv.toFixed(2)}`,
      `TOTAL: S/ ${total.toFixed(2)}`,
      '',
      'Este mensaje contiene el detalle referencial de la venta.'
    ].join('\n');
    return `https://wa.me/${telefono}?text=${encodeURIComponent(mensaje)}`;
  }

  get telefonoHistorialInvalido(): boolean {
    return Boolean(this.telefonoHistorial.trim() && !normalizarTelefonoWhatsApp(this.telefonoHistorial));
  }
}

