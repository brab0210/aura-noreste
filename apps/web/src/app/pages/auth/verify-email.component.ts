import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-shell">
      <div class="auth-card">
        <p class="eyebrow">Seguridad</p>
        <h1>Verificar correo</h1>
        <p class="subtitle">Ingresá o confirmá el token recibido en tu email.</p>

        <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>
        <div *ngIf="successMessage" class="alert success" role="status">{{ successMessage }}</div>

        <form (ngSubmit)="onVerify()" class="auth-form">
          <label>
            <span>Token de verificación</span>
            <input type="text" name="token" [(ngModel)]="token" required />
          </label>
          <button type="submit" class="btn-primary" [disabled]="submitting">
            {{ submitting ? 'Verificando...' : 'Confirmar email' }}
          </button>
        </form>

        <p class="footer-note">
          <a routerLink="/login" class="inline-link">Ir a iniciar sesión</a>
        </p>
      </div>
    </section>
  `,
})
export class VerifyEmailComponent implements OnInit {
  token = '';
  submitting = false;
  errorMessage: string | null = null;
  successMessage: string | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    const queryToken = this.route.snapshot.queryParamMap.get('token');
    if (queryToken) {
      this.token = queryToken;
      this.onVerify();
    }
  }

  onVerify(): void {
    if (!this.token) return;
    this.errorMessage = null;
    this.successMessage = null;
    this.submitting = true;

    this.authService.verifyEmail(this.token).subscribe({
      next: (res) => {
        this.submitting = false;
        this.successMessage = res.message;
      },
      error: (err) => {
        this.submitting = false;
        this.errorMessage = err?.error?.message || 'Token inválido o expirado.';
      },
    });
  }
}
