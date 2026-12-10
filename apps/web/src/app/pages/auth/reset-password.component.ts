import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="auth-shell">
      <div class="auth-card">
        <p class="eyebrow">Seguridad</p>
        <h1>Nueva contraseña</h1>
        <p class="subtitle">Elegí una nueva contraseña de al menos 8 caracteres.</p>

        <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>
        <div *ngIf="successMessage" class="alert success" role="status">{{ successMessage }}</div>

        <form (ngSubmit)="onSubmit()" class="auth-form">
          <label>
            <span>Token de restablecimiento</span>
            <input type="text" name="token" [(ngModel)]="token" required />
          </label>
          <label>
            <span>Nueva contraseña</span>
            <input type="password" name="newPassword" [(ngModel)]="newPassword" required minlength="8" />
          </label>
          <button type="submit" class="btn-primary" [disabled]="submitting">
            {{ submitting ? 'Guardando...' : 'Actualizar contraseña' }}
          </button>
        </form>

        <p class="footer-note">
          <a routerLink="/login" class="inline-link">Ir a iniciar sesión</a>
        </p>
      </div>
    </section>
  `,
})
export class ResetPasswordComponent implements OnInit {
  token = '';
  newPassword = '';
  submitting = false;
  errorMessage: string | null = null;
  successMessage: string | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
  }

  onSubmit(): void {
    this.errorMessage = null;
    this.successMessage = null;
    this.submitting = true;

    this.authService.resetPassword(this.token, this.newPassword).subscribe({
      next: (res) => {
        this.submitting = false;
        this.successMessage = res.message;
        setTimeout(() => this.router.navigate(['/login']), 1500);
      },
      error: (err) => {
        this.submitting = false;
        this.errorMessage = err?.error?.message || 'No se pudo actualizar la contraseña.';
      },
    });
  }
}
