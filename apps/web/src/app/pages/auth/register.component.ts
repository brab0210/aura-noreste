import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-shell">
      <div class="auth-card">
        <p class="eyebrow">Bienvenida a Aura Noreste</p>
        <h1>Crear cuenta</h1>
        <p class="subtitle">Registrate para guardar direcciones, favoritos y seguir tus pedidos.</p>

        <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>
        <div *ngIf="successMessage" class="alert success" role="status">
          <p>{{ successMessage }}</p>
          <p *ngIf="devToken" class="dev-token">
            Token de desarrollo: <code>{{ devToken }}</code>
            · <a [routerLink]="['/verify-email']" [queryParams]="{ token: devToken }" class="inline-link">Verificar ahora</a>
          </p>
        </div>

        <form (ngSubmit)="onSubmit()" class="auth-form">
          <div class="two-cols">
            <label>
              <span>Nombre</span>
              <input type="text" name="firstName" [(ngModel)]="firstName" />
            </label>
            <label>
              <span>Apellido</span>
              <input type="text" name="lastName" [(ngModel)]="lastName" />
            </label>
          </div>

          <label>
            <span>Email</span>
            <input type="email" name="email" [(ngModel)]="email" required />
          </label>

          <label>
            <span>Contraseña (mínimo 8 caracteres)</span>
            <input type="password" name="password" [(ngModel)]="password" required minlength="8" />
          </label>

          <button type="submit" class="btn-primary" [disabled]="submitting">
            {{ submitting ? 'Creando cuenta...' : 'Registrarme' }}
          </button>
        </form>

        <p class="footer-note">
          ¿Ya tenés cuenta? <a routerLink="/login" class="inline-link">Iniciar sesión</a>
        </p>
      </div>
    </section>
  `,
})
export class RegisterComponent {
  firstName = '';
  lastName = '';
  email = '';
  password = '';
  submitting = false;
  errorMessage: string | null = null;
  successMessage: string | null = null;
  devToken: string | null = null;

  constructor(private readonly authService: AuthService) {}

  onSubmit(): void {
    this.errorMessage = null;
    this.successMessage = null;
    this.submitting = true;

    this.authService
      .register({
        email: this.email,
        password: this.password,
        firstName: this.firstName || undefined,
        lastName: this.lastName || undefined,
      })
      .subscribe({
        next: (res) => {
          this.submitting = false;
          this.successMessage = res.message;
          this.devToken = res.devVerificationToken ?? null;
        },
        error: (err) => {
          this.submitting = false;
          this.errorMessage = err?.error?.message || 'No se pudo completar el registro.';
        },
      });
  }
}
