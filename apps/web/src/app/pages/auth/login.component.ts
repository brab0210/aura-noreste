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
    <section class="login-page">
      <aside class="login-visual" aria-hidden="true">
        <img
          src="images/home/photo-f61766864-960.jpg"
          srcset="images/home/photo-f61766864-500.jpg 500w, images/home/photo-f61766864-960.jpg 960w"
          sizes="(min-width: 900px) 50vw, 0px"
          alt=""
          loading="eager"
        />
      </aside>
      <div class="auth-card login-card">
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
          <button type="button" class="btn-secondary oauth-btn" (click)="oauth('google')">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
              <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.81Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.94H1.28v3.1A12 12 0 0 0 12 24Z" />
              <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6v-3.1H1.28a12 12 0 0 0 0 10.8l4.01-3.1Z" />
              <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.1C6.23 6.87 8.88 4.76 12 4.76Z" />
            </svg>
            <span>Google</span>
          </button>
          <button type="button" class="btn-secondary oauth-btn" (click)="oauth('github')">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
              <path fill="currentColor" d="M12 .5A11.5 11.5 0 0 0 .5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.79 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" />
            </svg>
            <span>GitHub</span>
          </button>
        </div>

        <p class="footer-note">
          ¿Todavía no tenés cuenta? <a routerLink="/register" [queryParams]="returnUrl ? { returnUrl } : null" class="inline-link">Registrate acá</a>
        </p>
      </div>
    </section>
  `,
  styles: [
    `
      .login-page {
        display: grid;
        grid-template-columns: 1fr;
      }
      .login-visual {
        display: none;
        position: relative;
        overflow: hidden;
        background: var(--color-canvas-subtle);
      }
      .login-visual img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: cover;
        object-position: 48% 50%;
      }
      .login-card {
        align-self: center;
        justify-self: center;
        margin: var(--space-2xl) var(--space-md);
        max-width: 440px;
        border: 0;
        box-shadow: none;
        background: transparent;
        padding: 0;
      }
      .login-card h1 {
        font-size: clamp(2.2rem, 1.6rem + 1.6vw, 3rem);
        letter-spacing: -0.02em;
        line-height: 1.05;
      }
      .login-card :is(input[type='email'], input[type='password']) {
        padding: 12px 14px;
        border-radius: var(--radius-md);
        transition: border-color 0.2s var(--ease-out), box-shadow 0.2s var(--ease-out);
      }
      .login-card :is(input:focus-visible, button:focus-visible, a:focus-visible) {
        outline: 2px solid var(--color-brand-primary);
        outline-offset: 2px;
      }
      .login-card .btn-primary {
        padding: 13px 18px;
        border-radius: var(--radius-pill);
        transition: background 0.2s var(--ease-out), transform 0.15s var(--ease-out);
      }
      .login-card .btn-primary:active:not(:disabled) {
        transform: scale(0.98);
      }
      .oauth-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        padding: 11px 16px;
        border-radius: var(--radius-pill);
        background: var(--color-white);
        font-weight: 500;
        transition: background 0.2s var(--ease-out), border-color 0.2s var(--ease-out),
          transform 0.15s var(--ease-out);
      }
      .oauth-btn {
        min-height: 44px;
      }
      .oauth-btn:hover:not(:disabled) {
        border-color: var(--color-brand-primary);
        transform: translateY(-2px);
      }
      .oauth-btn:active:not(:disabled) {
        transform: scale(0.98);
      }
      .login-card .btn-primary {
        min-height: 44px;
      }
      .login-card .inline-link,
      .login-card .checkbox-label {
        display: inline-flex;
        align-items: center;
        min-height: 44px;
      }
      .login-card .checkbox-label input {
        width: 18px;
        height: 18px;
        accent-color: var(--color-brand-primary);
      }
      .oauth-btn svg {
        flex: none;
      }
      @media (min-width: 900px) {
        .login-page {
          grid-template-columns: 1fr 1fr;
          /* alto del viewport menos announcement (~36px) y header (~64px) */
          height: calc(100vh - 110px);
        }
        .login-visual {
          display: block;
          margin: var(--space-lg) 0 var(--space-lg) var(--gutter);
          border-radius: var(--radius-lg);
        }
        .login-card .auth-form {
          gap: 10px;
        }
        .login-card .auth-form input {
          padding: 10px 14px;
        }
        .login-card .btn-primary {
          padding: 11px 18px;
        }
        .login-card .oauth-btn {
          padding: 9px 16px;
        }
        .login-card .divider {
          margin: 12px 0;
        }
        .login-card {
          margin: 0 var(--gutter);
        }
        .login-card h1 {
          font-size: 2.25rem;
        }
        .login-card .subtitle {
          margin-bottom: 14px;
        }
        .login-card .footer-note {
          margin-top: 12px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .login-card * {
          transition: none !important;
        }
      }
    `,
  ],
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
