import { AfterViewInit, Component, DestroyRef, ElementRef, HostListener, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, NavigationEnd, RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { RolService } from '../../core/services/rol.service';
import { BrandingService } from '../../core/services/branding.service';
import { ConfiguracionMarcaComponent } from '../configuracion-marca/configuracion-marca';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, ConfiguracionMarcaComponent],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css'
})
export class DashboardComponent implements AfterViewInit {
  menuAbierto = true;
  menuMovil = false;
  mostrarLogo = false;
  @ViewChild(ConfiguracionMarcaComponent) private configuracionLogo?: ConfiguracionMarcaComponent;
  @ViewChild('dialogoLogo', { static: true }) private dialogoLogo!: ElementRef<HTMLDialogElement>;
  private readonly ruta = inject(ActivatedRoute);
  @ViewChild('abrirMovil') private abrirMovil?: ElementRef<HTMLButtonElement>;
  @ViewChild('cerrarMovil') private cerrarMovil?: ElementRef<HTMLButtonElement>;
  private readonly destroyRef = inject(DestroyRef);
  usuario: any;

  menuAdmin = [
    { path: 'home',      label: 'Inicio',      icono: 'bi-speedometer2' },
    {path:'programa',label:'Servicios y fidelidad',icono:'bi-heart-fill'},
    { path: 'cotizaciones', label: 'Cotizaciones', icono: 'bi-file-earmark-text' },
    { path: 'clientes',  label: 'Clientes',    icono: 'bi-people-fill' },
    { path: 'vehiculos', label: 'Vehículos',   icono: 'bi-car-front-fill' },
    { path: 'ordenes',   label: 'Órdenes',     icono: 'bi-clipboard2-check-fill' },
    { path: 'servicios', label: 'Servicios',   icono: 'bi-tools' },
    { path: 'repuestos', label: 'Repuestos',   icono: 'bi-box-seam-fill' },
    { path: 'ventas',    label: 'Ventas',      icono: 'bi-cart-fill' },
    { path: 'facturas',  label: 'Facturación', icono: 'bi-receipt-cutoff' },
    { path: 'usuarios',  label: 'Usuarios',    icono: 'bi-person-gear' },
  ];

  menuMecanico = [
    {path:'programa',label:'Mantenimiento y alertas',icono:'bi-bell-fill'},
    { path: 'mecanico',  label: 'Mi panel',    icono: 'bi-wrench-adjustable-circle-fill' },
    { path: 'ordenes',   label: 'Órdenes',     icono: 'bi-clipboard2-check-fill' },
    { path: 'clientes',  label: 'Clientes',    icono: 'bi-people-fill' },
    { path: 'vehiculos', label: 'Vehículos',   icono: 'bi-car-front-fill' },
    { path: 'servicios', label: 'Servicios',   icono: 'bi-tools' },
    { path: 'repuestos', label: 'Repuestos',   icono: 'bi-box-seam-fill' },
  ];

  constructor(
    private auth: AuthService,
    public rol: RolService,
    private router: Router,
    public branding: BrandingService
  ) {
    this.usuario = this.auth.getUsuario();
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => { this.menuMovil = false; });
  }

  get inicioRuta(): string {
    return this.rol.isAdmin() ? '/dashboard/home' : this.rol.getRol() === 'cliente' ? '/dashboard/mi-cuenta' : '/dashboard/mecanico';
  }

  ngAfterViewInit(): void {
    this.ruta.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      if (params.get('logo') !== '1') return;
      if (this.rol.isAdmin()) queueMicrotask(() => this.abrirLogo());
      this.router.navigate([], { relativeTo: this.ruta, queryParams: { logo: null }, queryParamsHandling: 'merge', replaceUrl: true });
    });
  }

  abrirLogo(): void {
    if (!this.rol.isAdmin() || this.dialogoLogo.nativeElement.open) return;
    this.cerrarMenuMovil();
    this.mostrarLogo = true;
    this.dialogoLogo.nativeElement.showModal();
  }

  get logoOcupado(): boolean { return !!(this.configuracionLogo?.guardando || this.configuracionLogo?.restaurando); }

  cerrarLogo(): void {
    if (!this.logoOcupado) this.dialogoLogo.nativeElement.close();
  }

  cancelarLogo(event: Event): void {
    if (this.logoOcupado) event.preventDefault();
  }

  alCerrarLogo(): void { this.mostrarLogo = false; }

  clicDialogoLogo(event: MouseEvent): void {
    if (event.target === this.dialogoLogo.nativeElement) this.cerrarLogo();
  }

  abrirMenuMovil(): void {
    this.menuMovil = true;
    requestAnimationFrame(() => this.cerrarMovil?.nativeElement.focus());
  }

  @HostListener('document:keydown.escape')
  cerrarMenuMovil(): void {
    if (!this.menuMovil) return;
    this.menuMovil = false;
    this.abrirMovil?.nativeElement.focus();
  }

  get menuItems() {
    return this.rol.isAdmin() ? this.menuAdmin : this.rol.getRol()==='cliente' ? [{path:'mi-cuenta',label:'Mi cuenta y vehículos',icono:'bi-person-circle'}] : this.menuMecanico;
  }

  logout() { this.auth.logout(); }
}
