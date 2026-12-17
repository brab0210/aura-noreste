import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Address } from '../../core/auth/auth.models';
import { apiErrorMessage } from '../../core/api-error';
import { PlacesService, PlaceSuggestion } from '../../core/places/places.service';
import { UserAvatarComponent } from '../../shared/user-avatar/user-avatar.component';

type AddressForm = Omit<Address, 'id'> & { apartment: string };

const MAX_AVATAR_BYTES = 3 * 1024 * 1024;

function emptyAddress(label = 'Casa', isDefault = true): AddressForm {
  return {
    label,
    street: '',
    number: '',
    apartment: '',
    city: '',
    province: 'Misiones',
    postalCode: '',
    isDefault,
  };
}

@Component({
  selector: 'app-account',
  standalone: true,
  imports: [CommonModule, FormsModule, UserAvatarComponent],
  styleUrl: './account.component.scss',
  template: `
    <section class="account" *ngIf="user() as u">
      <aside class="identity">
        <div class="avatar-block">
          <app-user-avatar
            [size]="104"
            [firstName]="u.firstName"
            [lastName]="u.lastName"
            [email]="u.email"
            [avatarUrl]="u.avatarUrl"
          />
          <div class="avatar-actions">
            <label class="btn-secondary file-btn">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                (change)="onAvatarSelected($event)"
                [disabled]="avatarBusy()"
              />
              {{ u.avatarUrl ? 'Cambiar foto' : 'Subir foto' }}
            </label>
            <button
              type="button"
              class="btn-link"
              *ngIf="u.avatarUrl"
              (click)="removeAvatar()"
              [disabled]="avatarBusy()"
            >
              Quitar
            </button>
          </div>
          <p class="hint">JPG, PNG o WEBP. Hasta 3 MB.</p>
        </div>

        <p class="eyebrow">Mi cuenta · {{ u.role }}</p>
        <h1>{{ u.firstName || u.email }}</h1>
        <p class="identity-mail">{{ u.email }}</p>
        <p>
          <span class="status-pill" [class.ok]="u.isEmailVerified">
            {{ u.isEmailVerified ? 'Email verificado' : 'Email sin verificar' }}
          </span>
          <span class="status-pill" [class.ok]="u.isPhoneVerified">
            {{ u.isPhoneVerified ? 'Teléfono verificado' : 'Teléfono sin verificar' }}
          </span>
        </p>
        <button type="button" class="btn-secondary" (click)="logout()">Cerrar sesión</button>
      </aside>

      <div class="content">
        <div *ngIf="isOnboarding || u.needsOnboarding" class="alert success" role="status">
          <strong>Completá tu perfil:</strong> como ingresaste con un proveedor externo, confirmá tus datos de contacto y tu dirección para agilizar las compras.
        </div>
        <div class="live" aria-live="polite">
          <div *ngIf="feedback" class="alert success" role="status">{{ feedback }}</div>
          <div *ngIf="errorMessage" class="alert error" role="alert">{{ errorMessage }}</div>
          <p *ngIf="devToken" class="dev-token">Token de verificación (dev): <code>{{ devToken }}</code></p>
        </div>

        <!-- Datos personales -->
        <article class="panel" aria-labelledby="h-profile">
          <h2 id="h-profile">Datos personales</h2>
          <form (ngSubmit)="saveProfile()" class="auth-form">
            <div class="two-cols">
              <label>
                <span>Nombre</span>
                <input type="text" name="firstName" autocomplete="given-name" [(ngModel)]="firstName" />
              </label>
              <label>
                <span>Apellido</span>
                <input type="text" name="lastName" autocomplete="family-name" [(ngModel)]="lastName" />
              </label>
            </div>
            <label>
              <span>Teléfono</span>
              <input type="tel" name="phone" autocomplete="tel" [(ngModel)]="phone" placeholder="+5493764123456" />
            </label>
            <div class="actions">
              <button type="submit" class="btn-primary">Guardar perfil</button>
            </div>
          </form>

          <hr class="sep" />

          <h3>Verificación de teléfono (SMS simulado)</h3>
          <div class="otp-row" *ngIf="!u.isPhoneVerified">
            <button type="button" class="btn-secondary" (click)="sendOtp()" [disabled]="!phone">
              Enviar código OTP
            </button>
          </div>
          <p *ngIf="u.isPhoneVerified" class="small-muted">Tu teléfono ya está verificado.</p>
          <p *ngIf="devOtpCode" class="dev-token">Código OTP dev: <code>{{ devOtpCode }}</code></p>
          <div class="otp-verify" *ngIf="otpSent && !u.isPhoneVerified">
            <input type="text" name="otpCode" inputmode="numeric" aria-label="Código de 6 dígitos" [(ngModel)]="otpCode" maxlength="6" placeholder="Código de 6 dígitos" />
            <button type="button" class="btn-primary" (click)="verifyOtp()">Validar</button>
          </div>
        </article>

        <!-- Acceso -->
        <article class="panel" aria-labelledby="h-access">
          <h2 id="h-access">Acceso</h2>
          <p class="small-muted" *ngIf="!u.hasPassword">
            Ingresaste con {{ u.oauthProviders.join(' / ') }}, así que tu cuenta no tiene contraseña propia. Para crearla, usá «Olvidé mi contraseña» en el inicio de sesión.
          </p>

          <ng-container *ngIf="u.hasPassword">
            <form (ngSubmit)="changeEmail()" class="auth-form">
              <h3>Cambiar email</h3>
              <label>
                <span>Nuevo email</span>
                <input type="email" name="newEmail" autocomplete="email" required [(ngModel)]="emailForm.newEmail" />
              </label>
              <label>
                <span>Contraseña actual</span>
                <input type="password" name="emailPassword" autocomplete="current-password" required [(ngModel)]="emailForm.password" />
              </label>
              <p class="hint">Vas a tener que verificar la nueva dirección. El envío de correos es simulado en esta demo.</p>
              <div class="actions">
                <button type="submit" class="btn-primary" [disabled]="!emailForm.newEmail || !emailForm.password">Actualizar email</button>
              </div>
            </form>

            <hr class="sep" />

            <form (ngSubmit)="changePassword()" class="auth-form">
              <h3>Cambiar contraseña</h3>
              <label>
                <span>Contraseña actual</span>
                <input type="password" name="currentPassword" autocomplete="current-password" required [(ngModel)]="passwordForm.current" />
              </label>
              <div class="two-cols">
                <label>
                  <span>Nueva contraseña</span>
                  <input type="password" name="newPassword" autocomplete="new-password" minlength="8" required [(ngModel)]="passwordForm.next" />
                </label>
                <label>
                  <span>Repetir nueva</span>
                  <input type="password" name="repeatPassword" autocomplete="new-password" minlength="8" required [(ngModel)]="passwordForm.repeat" />
                </label>
              </div>
              <p class="hint">Mínimo 8 caracteres. Al cambiarla se cierran tus sesiones en otros dispositivos.</p>
              <div class="actions">
                <button type="submit" class="btn-primary" [disabled]="!passwordForm.current || !passwordForm.next">Actualizar contraseña</button>
              </div>
            </form>
          </ng-container>
        </article>

        <!-- Direcciones -->
        <article class="panel" aria-labelledby="h-addresses">
          <h2 id="h-addresses">Direcciones</h2>
          <p *ngIf="u.addresses.length === 0" class="small-muted">
            Todavía no agregaste direcciones de entrega.
          </p>

          <ul class="address-list" *ngIf="u.addresses.length > 0">
            <li *ngFor="let addr of u.addresses" class="address-item" [class.editing]="editingId() === addr.id">
              <div>
                <strong>{{ addr.label }}</strong>
                <span *ngIf="addr.isDefault" class="status-pill ok">Principal</span>
                <p>{{ addr.street }} {{ addr.number }} {{ addr.apartment || '' }}</p>
                <p>{{ addr.city }}, {{ addr.province }} (CP {{ addr.postalCode }})</p>
              </div>
              <div class="item-actions">
                <button type="button" class="btn-link action-edit" (click)="editAddress(addr)">Editar</button>
                <button type="button" class="btn-link danger" (click)="removeAddress(addr.id)">Eliminar</button>
              </div>
            </li>
          </ul>

          <hr class="sep" />

          <h3 id="address-form-title">{{ editingId() ? 'Editar dirección' : 'Nueva dirección' }}</h3>
          <form (ngSubmit)="saveAddress()" class="auth-form" aria-labelledby="address-form-title">
            <div class="places" *ngIf="places.enabled">
              <label for="places-input">
                <span>Buscar dirección</span>
              </label>
              <input
                id="places-input"
                type="text"
                name="placesSearch"
                role="combobox"
                autocomplete="off"
                aria-autocomplete="list"
                aria-controls="places-list"
                [attr.aria-expanded]="suggestions().length > 0"
                [attr.aria-activedescendant]="activeIndex() >= 0 ? 'place-opt-' + activeIndex() : null"
                [(ngModel)]="placesQuery"
                (ngModelChange)="onPlacesInput($event)"
                (keydown)="onPlacesKey($event)"
                placeholder="Empezá a escribir calle y altura"
              />
              <ul id="places-list" class="suggestions" role="listbox" *ngIf="suggestions().length > 0">
                <li
                  *ngFor="let s of suggestions(); let i = index"
                  [id]="'place-opt-' + i"
                  role="option"
                  [attr.aria-selected]="i === activeIndex()"
                  [class.active]="i === activeIndex()"
                  (mousedown)="$event.preventDefault(); pickSuggestion(s)"
                >
                  {{ s.text }}
                </li>
              </ul>
              <p class="hint" *ngIf="placesVerified()">
                ✓ Dirección verificada con Google. Podés ajustar los campos si hace falta.
              </p>
              <p class="hint" *ngIf="placesError()">No pudimos consultar Google; completá los campos a mano.</p>
            </div>

            <div class="two-cols">
              <label>
                <span>Etiqueta</span>
                <input type="text" name="label" [(ngModel)]="addressForm.label" required placeholder="Casa" />
              </label>
              <label>
                <span>Código postal</span>
                <input type="text" name="postalCode" autocomplete="postal-code" [(ngModel)]="addressForm.postalCode" required placeholder="3300" />
              </label>
            </div>
            <div class="two-cols">
              <label>
                <span>Calle</span>
                <input type="text" name="street" autocomplete="address-line1" [(ngModel)]="addressForm.street" required />
              </label>
              <label>
                <span>Altura</span>
                <input type="text" name="number" [(ngModel)]="addressForm.number" required />
              </label>
            </div>
            <div class="two-cols">
              <label>
                <span>Piso / depto (opcional)</span>
                <input type="text" name="apartment" autocomplete="address-line2" [(ngModel)]="addressForm.apartment" />
              </label>
              <label>
                <span>Ciudad</span>
                <input type="text" name="city" autocomplete="address-level2" [(ngModel)]="addressForm.city" required />
              </label>
            </div>
            <label>
              <span>Provincia</span>
              <input type="text" name="province" autocomplete="address-level1" [(ngModel)]="addressForm.province" required />
            </label>
            <label class="checkbox-label">
              <input type="checkbox" name="isDefault" [(ngModel)]="addressForm.isDefault" />
              <span>Usar como dirección principal</span>
            </label>
            <div class="actions">
              <button type="submit" class="btn-primary">{{ editingId() ? 'Guardar cambios' : 'Agregar dirección' }}</button>
              <button type="button" class="btn-secondary" *ngIf="editingId()" (click)="cancelEdit()">Cancelar</button>
            </div>
          </form>
        </article>
      </div>
    </section>
  `,
})
export class AccountComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly places = inject(PlacesService);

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
  devToken: string | null = null;

  readonly avatarBusy = signal(false);

  emailForm = { newEmail: '', password: '' };
  passwordForm = { current: '', next: '', repeat: '' };

  readonly editingId = signal<string | null>(null);
  addressForm: AddressForm = emptyAddress();

  placesQuery = '';
  readonly suggestions = signal<PlaceSuggestion[]>([]);
  readonly activeIndex = signal(-1);
  readonly placesVerified = signal(false);
  readonly placesError = signal(false);
  private placesTimer: ReturnType<typeof setTimeout> | null = null;
  private placesAbort: AbortController | null = null;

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

  ngOnDestroy(): void {
    if (this.placesTimer) clearTimeout(this.placesTimer);
    this.placesAbort?.abort();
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
        error: (err) => (this.errorMessage = apiErrorMessage(err, 'Error al guardar el perfil.')),
      });
  }

  // ── Avatar ────────────────────────────────────────────────────────────────
  onAvatarSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.clearMessages();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.errorMessage = 'Elegí una imagen JPG, PNG o WEBP.';
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      this.errorMessage = 'La imagen supera los 3 MB.';
      return;
    }
    this.avatarBusy.set(true);
    this.authService.uploadAvatar(file).subscribe({
      next: () => {
        this.avatarBusy.set(false);
        this.feedback = 'Foto actualizada.';
      },
      error: (err) => {
        this.avatarBusy.set(false);
        this.errorMessage = apiErrorMessage(err, 'No se pudo subir la foto.');
      },
    });
  }

  removeAvatar(): void {
    this.clearMessages();
    this.avatarBusy.set(true);
    this.authService.removeAvatar().subscribe({
      next: () => {
        this.avatarBusy.set(false);
        this.feedback = 'Foto eliminada.';
      },
      error: (err) => {
        this.avatarBusy.set(false);
        this.errorMessage = apiErrorMessage(err, 'No se pudo quitar la foto.');
      },
    });
  }

  // ── Acceso ────────────────────────────────────────────────────────────────
  changeEmail(): void {
    this.clearMessages();
    this.authService.changeEmail(this.emailForm.newEmail, this.emailForm.password).subscribe({
      next: (res) => {
        this.feedback = res.message;
        this.devToken = res.devVerificationToken ?? null;
        this.emailForm = { newEmail: '', password: '' };
      },
      error: (err) => (this.errorMessage = apiErrorMessage(err, 'No se pudo cambiar el email.')),
    });
  }

  changePassword(): void {
    this.clearMessages();
    if (this.passwordForm.next !== this.passwordForm.repeat) {
      this.errorMessage = 'Las contraseñas nuevas no coinciden.';
      return;
    }
    this.authService.changePassword(this.passwordForm.current, this.passwordForm.next).subscribe({
      next: (res) => {
        this.feedback = res.message;
        this.passwordForm = { current: '', next: '', repeat: '' };
      },
      error: (err) => (this.errorMessage = apiErrorMessage(err, 'No se pudo cambiar la contraseña.')),
    });
  }

  // ── Teléfono ──────────────────────────────────────────────────────────────
  sendOtp(): void {
    this.clearMessages();
    this.authService.sendPhoneOtp(this.phone).subscribe({
      next: (res) => {
        this.otpSent = true;
        this.devOtpCode = res.devOtpCode ?? null;
        this.feedback = res.message;
      },
      error: (err) => (this.errorMessage = apiErrorMessage(err, 'No se pudo enviar el código.')),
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
      error: (err) => (this.errorMessage = apiErrorMessage(err, 'Código inválido.')),
    });
  }

  // ── Direcciones ───────────────────────────────────────────────────────────
  editAddress(addr: Address): void {
    this.clearMessages();
    this.editingId.set(addr.id);
    this.addressForm = {
      label: addr.label,
      street: addr.street,
      number: addr.number,
      apartment: addr.apartment ?? '',
      city: addr.city,
      province: addr.province,
      postalCode: addr.postalCode,
      isDefault: addr.isDefault,
    };
    this.resetPlaces();
    document.getElementById('address-form-title')?.scrollIntoView({ block: 'center' });
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.addressForm = emptyAddress('Casa', (this.user()?.addresses.length ?? 0) === 0);
    this.resetPlaces();
  }

  saveAddress(): void {
    this.clearMessages();
    const payload = {
      ...this.addressForm,
      apartment: this.addressForm.apartment.trim() || undefined,
    };
    const id = this.editingId();
    const request = id
      ? this.authService.updateAddress(id, payload)
      : this.authService.createAddress(payload);
    request.subscribe({
      next: () => {
        this.feedback = id ? 'Dirección actualizada.' : 'Dirección agregada.';
        this.cancelEdit();
      },
      error: (err) => (this.errorMessage = apiErrorMessage(err, 'No se pudo guardar la dirección.')),
    });
  }

  removeAddress(id: string): void {
    this.clearMessages();
    this.authService.deleteAddress(id).subscribe({
      next: () => {
        this.feedback = 'Dirección eliminada.';
        if (this.editingId() === id) this.cancelEdit();
      },
      error: (err) => (this.errorMessage = apiErrorMessage(err, 'No se pudo eliminar.')),
    });
  }

  // ── Autocompletado de direcciones (Google Places) ─────────────────────────
  onPlacesInput(value: string): void {
    this.placesVerified.set(false);
    this.placesError.set(false);
    if (this.placesTimer) clearTimeout(this.placesTimer);
    this.placesAbort?.abort();
    if (value.trim().length < 3) {
      this.suggestions.set([]);
      this.activeIndex.set(-1);
      return;
    }
    this.placesTimer = setTimeout(() => void this.fetchSuggestions(value.trim()), 300);
  }

  private async fetchSuggestions(query: string): Promise<void> {
    this.placesAbort = new AbortController();
    try {
      this.suggestions.set(await this.places.suggest(query, this.placesAbort.signal));
      this.activeIndex.set(-1);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      this.suggestions.set([]);
      this.placesError.set(true);
    }
  }

  onPlacesKey(event: KeyboardEvent): void {
    const count = this.suggestions().length;
    if (!count) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex.set((this.activeIndex() + 1) % count);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeIndex.set((this.activeIndex() - 1 + count) % count);
    } else if (event.key === 'Enter' && this.activeIndex() >= 0) {
      event.preventDefault();
      void this.pickSuggestion(this.suggestions()[this.activeIndex()]);
    } else if (event.key === 'Escape') {
      this.suggestions.set([]);
      this.activeIndex.set(-1);
    }
  }

  async pickSuggestion(suggestion: PlaceSuggestion): Promise<void> {
    this.suggestions.set([]);
    this.activeIndex.set(-1);
    this.placesQuery = suggestion.text;
    try {
      const parsed = await this.places.resolve(suggestion.placeId);
      this.addressForm = {
        ...this.addressForm,
        street: parsed.street || this.addressForm.street,
        number: parsed.number || this.addressForm.number,
        apartment: parsed.apartment || this.addressForm.apartment,
        city: parsed.city || this.addressForm.city,
        province: parsed.province || this.addressForm.province,
        postalCode: parsed.postalCode || this.addressForm.postalCode,
      };
      this.placesVerified.set(true);
    } catch {
      this.placesError.set(true);
    }
  }

  private resetPlaces(): void {
    this.placesQuery = '';
    this.suggestions.set([]);
    this.activeIndex.set(-1);
    this.placesVerified.set(false);
    this.placesError.set(false);
  }

  logout(): void {
    this.authService.logout().subscribe(() => this.router.navigate(['/']));
  }

  private clearMessages(): void {
    this.feedback = null;
    this.errorMessage = null;
    this.devToken = null;
  }
}
