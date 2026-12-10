import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { rememberReturnUrl, safeReturnUrl } from '../../core/auth/return-url';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-shell">
      <div class="auth-card">
        <p class="eyebrow">Cuenta Aura Noreste</p>
        <h1>Iniciar sesión</h1>
        <p class="subtitle">Ingresá con tu email o continuá con un proveedor externo.</p>

        <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>

        <form (ngSubmit)="onSubmit()" class="auth-form">
          <label>
            <span>Email</span>
            <input type="email" name="email" [(ngModel)]="email" required autocomplete="email" />
          </label>

          <label>
            <span>Contraseña</span>
            <input type="password" name="password" [(ngModel)]="password" required autocomplete="current-password" />
          </label>

          <div class="form-row">
            <label class="checkbox-label">
              <input type="checkbox" name="keepSignedIn" [(ngModel)]="keepSignedIn" />
              <span>Mantener sesión (sujeto a 48h de actividad)</span>
            </label>
            <a routerLink="/forgot-password" class="inline-link">¿Olvidaste tu clave?</a>
          </div>

          <button type="submit" class="btn-primary" [disabled]="submitting">
            {{ submitting ? 'Ingresando...' : 'Ingresar' }}
          </button>
        </form>

        <div class="divider"><span>o continuá con</span></div>

        <div class="oauth-buttons">
          <button type="button" class="btn-secondary" (click)="oauth('google')">Google</button>
          <button type="button" class="btn-secondary" (click)="oauth('github')">GitHub</button>
        </div>

        <p class="footer-note">
          ¿Todavía no tenés cuenta? <a routerLink="/register" [queryParams]="returnUrl ? { returnUrl } : null" class="inline-link">Registrate acá</a>
        </p>
      </div>
    </section>
  `,
})
export class LoginComponent implements OnInit {
  email = '';
  password = '';
  keepSignedIn = false;
  submitting = false;
  errorMessage: string | null = null;
  /** Ruta interna a la que volver tras ingresar (ya validada). */
  returnUrl: string | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
    const err = this.route.snapshot.queryParamMap.get('error');
    if (err === 'oauth_failed') {
      this.errorMessage = 'No se pudo completar el acceso con el proveedor externo.';
    }
  }

  onSubmit(): void {
    this.errorMessage = null;
    this.submitting = true;
    this.authService
      .login({ email: this.email, password: this.password, keepSignedIn: this.keepSignedIn })
      .subscribe({
        next: () => {
          this.submitting = false;
          void this.router.navigateByUrl(this.returnUrl ?? '/account');
        },
        error: (err) => {
          this.submitting = false;
          this.errorMessage = err?.error?.message || 'Credenciales inválidas.';
        },
      });
  }

  oauth(provider: 'google' | 'github'): void {
    rememberReturnUrl(this.returnUrl);
    this.authService.startOAuth(provider);
  }
}
