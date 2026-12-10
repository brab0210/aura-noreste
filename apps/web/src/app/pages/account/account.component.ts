import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-account',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <section class="account-shell" *ngIf="user() as u">
      <div class="account-header">
        <div>
          <p class="eyebrow">Mi cuenta · {{ u.role }}</p>
          <h1>Hola, {{ u.firstName || u.email }}</h1>
          <p class="subtitle">
            Email: <strong>{{ u.email }}</strong>
            <span class="status-pill" [class.ok]="u.isEmailVerified">
              {{ u.isEmailVerified ? 'Verificado' : 'Pendiente verificación' }}
            </span>
          </p>
        </div>
        <button type="button" class="btn-secondary" (click)="logout()">Cerrar sesión</button>
      </div>

      <div *ngIf="isOnboarding || u.needsOnboarding" class="alert success" role="status">
        <strong>Completá tu perfil:</strong> Como ingresaste con proveedor externo, confirmá tus datos de contacto y dirección para agilizar tus compras.
      </div>

      <div *ngIf="feedback" class="alert success" role="status">{{ feedback }}</div>
      <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>

      <div class="account-grid">
        <!-- Perfil -->
        <article class="panel">
          <h2>Datos personales</h2>
          <form (ngSubmit)="saveProfile()" class="auth-form">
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
              <span>Teléfono</span>
              <input type="text" name="phone" [(ngModel)]="phone" placeholder="+5493764123456" />
            </label>

            <button type="submit" class="btn-primary">Guardar perfil</button>
          </form>

          <hr class="sep" />

          <h3>Verificación de teléfono (Mock SMS)</h3>
          <p class="small-muted">
            Estado:
            <span class="status-pill" [class.ok]="u.isPhoneVerified">
              {{ u.isPhoneVerified ? 'Teléfono verificado' : 'No verificado' }}
            </span>
          </p>

          <div class="otp-row" *ngIf="!u.isPhoneVerified">
            <button type="button" class="btn-secondary" (click)="sendOtp()" [disabled]="!phone">
              Enviar código OTP
            </button>
          </div>
          <p *ngIf="devOtpCode" class="dev-token">Código OTP dev: <code>{{ devOtpCode }}</code></p>

          <div class="otp-verify" *ngIf="otpSent && !u.isPhoneVerified">
            <input type="text" name="otpCode" [(ngModel)]="otpCode" maxlength="6" placeholder="Código de 6 dígitos" />
            <button type="button" class="btn-primary" (click)="verifyOtp()">Validar</button>
          </div>
        </article>

        <!-- Direcciones -->
        <article class="panel">
          <h2>Direcciones guardadas</h2>
          <div *ngIf="u.addresses.length === 0" class="small-muted">
            Todavía no agregaste direcciones de entrega.
          </div>

          <ul class="address-list" *ngIf="u.addresses.length > 0">
            <li *ngFor="let addr of u.addresses" class="address-item">
              <div>
                <strong>{{ addr.label }}</strong>
                <span *ngIf="addr.isDefault" class="status-pill ok">Principal</span>
                <p>{{ addr.street }} {{ addr.number }} {{ addr.apartment || '' }}</p>
                <p>{{ addr.city }}, {{ addr.province }} (CP {{ addr.postalCode }})</p>
              </div>
              <button type="button" class="btn-link" (click)="removeAddress(addr.id)">Eliminar</button>
            </li>
          </ul>

          <hr class="sep" />

          <h3>Nueva dirección</h3>
          <form (ngSubmit)="addAddress()" class="auth-form">
            <div class="two-cols">
              <label>
                <span>Etiqueta</span>
                <input type="text" name="label" [(ngModel)]="newAddress.label" required placeholder="Casa" />
              </label>
              <label>
                <span>Código Postal</span>
                <input type="text" name="postalCode" [(ngModel)]="newAddress.postalCode" required placeholder="3300" />
              </label>
            </div>
            <div class="two-cols">
              <label>
                <span>Calle</span>
                <input type="text" name="street" [(ngModel)]="newAddress.street" required />
              </label>
              <label>
                <span>Altura</span>
                <input type="text" name="number" [(ngModel)]="newAddress.number" required />
              </label>
            </div>
            <div class="two-cols">
              <label>
                <span>Ciudad</span>
                <input type="text" name="city" [(ngModel)]="newAddress.city" required />
              </label>
              <label>
                <span>Provincia</span>
                <input type="text" name="province" [(ngModel)]="newAddress.province" required />
              </label>
            </div>
            <button type="submit" class="btn-primary">Agregar dirección</button>
          </form>
        </article>
      </div>
    </section>
  `,
})
export class AccountComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly user = this.authService.user;
  isOnboarding = false;

  firstName = '';
  lastName = '';
  phone = '';

  otpSent = false;
  otpCode = '';
  devOtpCode: string | null = null;

  feedback: string | null = null;
  errorMessage: string | null = null;

  newAddress = {
    label: 'Casa',
    street: '',
    number: '',
    apartment: '',
    city: '',
    province: 'Misiones',
    postalCode: '',
    isDefault: true,
  };

  ngOnInit(): void {
    this.isOnboarding = this.route.snapshot.queryParamMap.get('onboarding') === '1';
    this.authService.loadProfile().subscribe({
      next: (u) => {
        this.firstName = u.firstName ?? '';
        this.lastName = u.lastName ?? '';
        this.phone = u.phone ?? '';
      },
    });
  }

  saveProfile(): void {
    this.clearMessages();
    this.authService
      .updateProfile({
        firstName: this.firstName,
        lastName: this.lastName,
        phone: this.phone,
        completeOnboarding: true,
      })
      .subscribe({
        next: () => {
          this.isOnboarding = false;
          this.feedback = 'Perfil actualizado correctamente.';
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Error al guardar el perfil.';
        },
      });
  }

  sendOtp(): void {
    this.clearMessages();
    this.authService.sendPhoneOtp(this.phone).subscribe({
      next: (res) => {
        this.otpSent = true;
        this.devOtpCode = res.devOtpCode ?? null;
        this.feedback = res.message;
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'No se pudo enviar el código.';
      },
    });
  }

  verifyOtp(): void {
    this.clearMessages();
    this.authService.verifyPhoneOtp(this.otpCode).subscribe({
      next: (res) => {
        this.feedback = res.message;
        this.otpSent = false;
        this.devOtpCode = null;
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'Código inválido.';
      },
    });
  }

  addAddress(): void {
    this.clearMessages();
    this.authService.createAddress(this.newAddress).subscribe({
      next: () => {
        this.feedback = 'Dirección agregada.';
        this.newAddress = {
          label: 'Trabajo',
          street: '',
          number: '',
          apartment: '',
          city: '',
          province: 'Misiones',
          postalCode: '',
          isDefault: false,
        };
      },
      error: (err) => {
        this.errorMessage = err?.error?.message || 'No se pudo agregar la dirección.';
      },
    });
  }

  removeAddress(id: string): void {
    this.clearMessages();
    this.authService.deleteAddress(id).subscribe({
      next: () => (this.feedback = 'Dirección eliminada.'),
      error: (err) => {
        this.errorMessage = err?.error?.message || 'No se pudo eliminar.';
      },
    });
  }

  logout(): void {
    this.authService.logout().subscribe(() => this.router.navigate(['/']));
  }

  private clearMessages(): void {
    this.feedback = null;
    this.errorMessage = null;
  }
}
