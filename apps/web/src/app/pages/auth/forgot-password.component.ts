import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-shell">
      <div class="auth-card">
        <p class="eyebrow">Recuperar acceso</p>
        <h1>Restablecer contraseña</h1>
        <p class="subtitle">Te enviaremos un token de un solo uso para definir una nueva clave.</p>

        <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>
        <div *ngIf="successMessage" class="alert success" role="status">
          <p>{{ successMessage }}</p>
          <p *ngIf="devResetToken" class="dev-token">
            Token dev: <code>{{ devResetToken }}</code>
            · <a [routerLink]="['/reset-password']" [queryParams]="{ token: devResetToken }" class="inline-link">Cambiar clave</a>
          </p>
        </div>

        <form (ngSubmit)="onSubmit()" class="auth-form">
          <label>
            <span>Email</span>
            <input type="email" name="email" [(ngModel)]="email" required />
          </label>
          <button type="submit" class="btn-primary" [disabled]="submitting">
            {{ submitting ? 'Enviando...' : 'Enviar instrucciones' }}
          </button>
        </form>

        <p class="footer-note">
          <a routerLink="/login" class="inline-link">Volver a iniciar sesión</a>
        </p>
      </div>
    </section>
  `,
})
export class ForgotPasswordComponent {
  email = '';
  submitting = false;
  errorMessage: string | null = null;
  successMessage: string | null = null;
  devResetToken: string | null = null;

  constructor(private readonly authService: AuthService) {}

  onSubmit(): void {
    this.errorMessage = null;
    this.successMessage = null;
    this.submitting = true;

    this.authService.forgotPassword(this.email).subscribe({
      next: (res) => {
        this.submitting = false;
        this.successMessage = res.message;
        this.devResetToken = res.devResetToken ?? null;
      },
      error: (err) => {
        this.submitting = false;
        this.errorMessage = err?.error?.message || 'Error al solicitar recuperación.';
      },
    });
  }
}
