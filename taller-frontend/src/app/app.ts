import { Component, inject, signal } from '@angular/core';
import { ThemeService } from './core/services/theme.service';
import { BrandingService } from './core/services/branding.service';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  readonly appearance = inject(ThemeService);
  readonly branding = inject(BrandingService);
  protected readonly title = signal('taller-frontend');
}
