import { Component, DestroyRef, inject, signal } from '@angular/core';
import { ThemeService } from './core/services/theme.service';
import { BrandingService } from './core/services/branding.service';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EsqueletoCargaComponent } from './shared/components/esqueleto-carga/esqueleto-carga';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, EsqueletoCargaComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly appearance = inject(ThemeService);
  readonly branding = inject(BrandingService);
  readonly navegando = signal(false);
  private esperaNavegacion?: ReturnType<typeof setTimeout>;
  protected readonly title = signal('taller-frontend');

  constructor() {
    const router = inject(Router);
    const destroyRef = inject(DestroyRef);
    router.events.pipe(takeUntilDestroyed(destroyRef)).subscribe(evento => {
      if (evento instanceof NavigationStart) {
        clearTimeout(this.esperaNavegacion);
        this.esperaNavegacion = setTimeout(() => this.navegando.set(true), 180);
      } else if (evento instanceof NavigationEnd || evento instanceof NavigationCancel || evento instanceof NavigationError || evento instanceof NavigationSkipped) {
        clearTimeout(this.esperaNavegacion);
        this.navegando.set(false);
      }
    });
    destroyRef.onDestroy(() => clearTimeout(this.esperaNavegacion));
  }
}
