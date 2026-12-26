import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { Address } from '../../core/auth/auth.models';
import { CartService } from '../../core/cart/cart.service';
import {
  CheckoutRequest,
  CheckoutService,
  DeliveryMethod,
  DeliveryQuote,
  PickupPoint,
} from '../../core/checkout/checkout.service';
import { apiErrorMessage } from '../../core/api-error';
import { formatArs } from '../../core/money';
import { TestCardComponent } from '../../shared/test-card/test-card.component';

type Step = 'contact' | 'delivery' | 'review';

const POSTAL_CODE = /^[A-Za-z]?\d{4}([A-Za-z]{3})?$/;

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TestCardComponent],
  template: `
    <section class="checkout-page">
      <h1>Finalizar compra</h1>

      <ol class="steps" aria-label="Pasos del checkout">
        <li *ngFor="let s of stepList; let i = index"
            [class.current]="step() === s.id"
            [class.done]="stepIndex() > i"
            [attr.aria-current]="step() === s.id ? 'step' : null">
          <span class="num">{{ i + 1 }}</span> {{ s.label }}
        </li>
      </ol>

      <div *ngIf="loading()" class="state-message" role="status">Cargando tu bolsa…</div>

      <div *ngIf="!loading() && cart.lines().length === 0" class="state-message">
        <p>Tu carrito está vacío.</p>
        <a class="primary-button" routerLink="/">Explorar prendas</a>
      </div>

      <div class="layout" *ngIf="!loading() && cart.lines().length > 0">
        <div class="panel">
          <!-- Paso 1: contacto -->
          <form *ngIf="step() === 'contact'" [formGroup]="contactForm" (ngSubmit)="goDelivery()" novalidate>
            <h2>Datos de contacto</h2>
            <label>Nombre y apellido
              <input formControlName="name" autocomplete="name" />
              <span class="field-error" *ngIf="invalid(contactForm, 'name')">Ingresá tu nombre (mín. 2 caracteres).</span>
            </label>
            <label>Teléfono
              <input formControlName="phone" autocomplete="tel" inputmode="tel" />
              <span class="field-error" *ngIf="invalid(contactForm, 'phone')">Ingresá un teléfono válido.</span>
            </label>
            <label>Email
              <input formControlName="email" type="email" autocomplete="email" />
              <span class="field-error" *ngIf="invalid(contactForm, 'email')">Ingresá un email válido.</span>
            </label>
            <div class="actions">
              <a routerLink="/carrito" class="link-button">Volver a la bolsa</a>
              <button type="submit" class="primary-button">Continuar</button>
            </div>
          </form>

          <!-- Paso 2: entrega -->
          <div *ngIf="step() === 'delivery'">
            <h2>Entrega</h2>
            <div class="method-options" role="radiogroup" aria-label="Método de entrega">
              <label class="method" [class.selected]="method() === 'DELIVERY'">
                <input type="radio" name="method" value="DELIVERY" [checked]="method() === 'DELIVERY'" (change)="setMethod('DELIVERY')" />
                <span><strong>Envío a domicilio</strong><small>Cotizado por código postal</small></span>
              </label>
              <label class="method" [class.selected]="method() === 'PICKUP'">
                <input type="radio" name="method" value="PICKUP" [checked]="method() === 'PICKUP'" (change)="setMethod('PICKUP')" />
                <span><strong>Retiro en punto</strong><small>Sin costo</small></span>
              </label>
            </div>

            <form *ngIf="method() === 'DELIVERY'" [formGroup]="addressForm" novalidate>
              <div class="saved" *ngIf="savedAddresses().length > 0">
                <label>Usar una dirección guardada
                  <select (change)="useSaved($any($event.target).value)">
                    <option value="">Elegir…</option>
                    <option *ngFor="let a of savedAddresses()" [value]="a.id">
                      {{ a.label }} — {{ a.street }} {{ a.number }}, {{ a.city }}
                    </option>
                  </select>
                </label>
              </div>
              <div class="grid">
                <label class="wide">Calle
                  <input formControlName="street" autocomplete="address-line1" />
                  <span class="field-error" *ngIf="invalid(addressForm, 'street')">Requerido.</span>
                </label>
                <label>Número
                  <input formControlName="number" />
                  <span class="field-error" *ngIf="invalid(addressForm, 'number')">Requerido.</span>
                </label>
                <label>Piso / depto (opcional)
                  <input formControlName="apartment" autocomplete="address-line2" />
                </label>
                <label>Ciudad
                  <input formControlName="city" autocomplete="address-level2" />
                  <span class="field-error" *ngIf="invalid(addressForm, 'city')">Requerido.</span>
                </label>
                <label>Provincia
                  <input formControlName="province" autocomplete="address-level1" />
                  <span class="field-error" *ngIf="invalid(addressForm, 'province')">Requerido.</span>
                </label>
                <label>Código postal
                  <input formControlName="postalCode" autocomplete="postal-code" maxlength="8" />
                  <span class="field-error" *ngIf="invalid(addressForm, 'postalCode')">Código postal inválido.</span>
                </label>
              </div>

              <button type="button" class="secondary-button" [disabled]="quoting()" (click)="requestQuote()">
                {{ quoting() ? 'Cotizando…' : 'Calcular envío' }}
              </button>

              <p class="quote" *ngIf="quote() as q" role="status">
                <strong>{{ q.freeShipping ? 'Envío gratis' : formatArs(q.costArs) }}</strong>
                · {{ q.zone }} · llega en {{ q.estimatedDays.min }}–{{ q.estimatedDays.max }} días hábiles
                <small class="muted">Cotización de demostración.</small>
              </p>
              <p class="muted" *ngIf="quote() && !quote()!.freeShipping && +quote()!.remainingForFreeShippingArs > 0">
                Te faltan {{ formatArs(quote()!.remainingForFreeShippingArs) }} para envío gratis.
              </p>
            </form>

            <fieldset *ngIf="method() === 'PICKUP'" class="pickup" [disabled]="pickupLoading()">
              <legend>Elegí un punto de retiro</legend>
              <p *ngIf="pickupLoading()" class="muted" role="status">Cargando puntos…</p>
              <label class="method" *ngFor="let p of pickupPoints()" [class.selected]="pickupPointId() === p.id">
                <input type="radio" name="pickup" [value]="p.id" [checked]="pickupPointId() === p.id" (change)="pickupPointId.set(p.id)" />
                <span><strong>{{ p.name }}</strong><small>{{ p.address }}, {{ p.city }} · {{ p.hours }}</small></span>
              </label>
            </fieldset>

            <p *ngIf="stepError()" class="feedback error" role="alert">{{ stepError() }}</p>
            <div class="actions">
              <button type="button" class="link-button" (click)="step.set('contact')">Volver</button>
              <button type="button" class="primary-button" (click)="goReview()">Continuar</button>
            </div>
          </div>

          <!-- Paso 3: revisión y pago -->
          <div *ngIf="step() === 'review'">
            <h2>Revisá tu pedido</h2>
            <dl class="review">
              <div><dt>Contacto</dt>
                <dd>{{ contactForm.getRawValue().name }} · {{ contactForm.getRawValue().phone }}<br />{{ contactForm.getRawValue().email }}</dd></div>
              <div><dt>Entrega</dt>
                <dd *ngIf="method() === 'DELIVERY'">
                  {{ addressForm.getRawValue().street }} {{ addressForm.getRawValue().number }}<ng-container *ngIf="addressForm.getRawValue().apartment">, {{ addressForm.getRawValue().apartment }}</ng-container>,
                  {{ addressForm.getRawValue().city }}, {{ addressForm.getRawValue().province }} ({{ addressForm.getRawValue().postalCode }})
                </dd>
                <dd *ngIf="method() === 'PICKUP' && selectedPickup() as p">
                  Retiro en {{ p.name }} — {{ p.address }}, {{ p.city }}
                </dd>
              </div>
            </dl>
            <p class="muted">Al pagar reservamos tu stock por 10 minutos mientras completás el pago en Mercado Pago.</p>
            <p *ngIf="quotaExhausted(); else testCardHint" class="feedback error" role="alert">
              Ya usaste tus 2 compras de prueba.
            </p>
            <ng-template #testCardHint>
              <details class="test-card-hint">
                <summary>¿Vas a probar la compra? Ver datos de la tarjeta de prueba</summary>
                <app-test-card [remaining]="remaining()" />
              </details>
            </ng-template>
            <p *ngIf="payError()" class="feedback error" role="alert">
              {{ payError() }}
              <a routerLink="/carrito" class="link-button">Revisar la bolsa</a>
            </p>
            <div class="actions">
              <button type="button" class="link-button" [disabled]="paying()" (click)="step.set('delivery')">Volver</button>
              <button type="button" class="primary-button" [disabled]="paying() || cart.hasStockIssue() || quotaExhausted()" (click)="pay()">
                {{ paying() ? 'Redirigiendo a Mercado Pago…' : 'Pagar ' + formatArs(estimatedTotal()) }}
              </button>
            </div>
          </div>
        </div>

        <aside class="summary" aria-label="Resumen de compra">
          <h2>Tu pedido</h2>
          <ul>
            <li *ngFor="let l of cart.lines()">
              <span>{{ l.productName }} ({{ l.size }}) × {{ l.quantity }}</span>
              <span>{{ formatArs(l.lineTotal) }}</span>
            </li>
          </ul>
          <dl class="totals">
            <div><dt>Subtotal</dt><dd>{{ formatArs(cart.totals().subtotal) }}</dd></div>
            <div *ngIf="+cart.totals().discountAmount > 0">
              <dt>Descuento</dt><dd>−{{ formatArs(cart.totals().discountAmount) }}</dd>
            </div>
            <div><dt>Envío</dt>
              <dd>{{ shippingLabel() }}</dd></div>
            <div class="grand-total"><dt>Total</dt><dd>{{ formatArs(estimatedTotal()) }}</dd></div>
          </dl>
          <p class="muted">El total final lo confirma el servidor al crear el pedido.</p>
        </aside>
      </div>
    </section>
  `,
  styles: [
    `
      .checkout-page { max-width: 1100px; margin: 0 auto; padding: 32px 16px 56px; }
      h1 { font-family: var(--font-serif); font-size: 2.2rem; margin-bottom: 16px; }
      h2 { font-size: 1.15rem; margin-bottom: 16px; }
      .steps { list-style: none; display: flex; flex-wrap: wrap; gap: 8px 24px; margin-bottom: 24px; padding: 0; color: var(--color-ink-muted); font-size: 0.9rem; }
      .steps .num { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--color-border); margin-right: 6px; font-size: 0.8rem; }
      .steps .current { color: var(--color-ink); font-weight: 600; }
      .steps .current .num, .steps .done .num { background: var(--color-brand-primary); color: var(--color-white); border-color: var(--color-brand-primary); }
      .layout { display: grid; gap: 32px; grid-template-columns: 1fr; }
      @media (min-width: 900px) { .layout { grid-template-columns: 3fr 2fr; } }
      .panel, .summary { background: var(--color-white); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 24px; align-self: start; }
      label { display: grid; gap: 4px; font-size: 0.85rem; color: var(--color-ink-muted); margin-bottom: 14px; }
      input:not([type='radio']), select { padding: 10px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); font: inherit; color: var(--color-ink); background: var(--color-white); }
      input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--color-brand-primary); outline-offset: 2px; }
      .grid { display: grid; gap: 0 16px; grid-template-columns: 1fr 1fr; }
      .grid .wide { grid-column: 1 / -1; }
      .field-error { color: var(--color-accent-terracota); font-size: 0.8rem; }
      .method-options { display: grid; gap: 12px; margin-bottom: 20px; }
      .method { display: flex; gap: 12px; align-items: flex-start; border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 12px; cursor: pointer; margin-bottom: 0; color: var(--color-ink); }
      .method.selected { border-color: var(--color-brand-primary); box-shadow: inset 0 0 0 1px var(--color-brand-primary); }
      .method small { display: block; color: var(--color-ink-muted); }
      .pickup { border: 0; display: grid; gap: 12px; padding: 0; }
      .pickup legend { font-weight: 600; margin-bottom: 12px; }
      .saved { margin-bottom: 8px; }
      .quote { margin-top: 16px; }
      .muted { color: var(--color-ink-muted); font-size: 0.85rem; }
      .actions { display: flex; justify-content: space-between; align-items: center; margin-top: 24px; }
      .primary-button { background: var(--color-brand-primary); color: var(--color-white); border: 0; border-radius: var(--radius-sm); padding: 12px 20px; cursor: pointer; text-decoration: none; }
      .primary-button:hover:not(:disabled) { background: var(--color-brand-hover); }
      .secondary-button { background: var(--color-white); color: var(--color-brand-primary); border: 1px solid var(--color-brand-primary); border-radius: var(--radius-sm); padding: 10px 16px; cursor: pointer; }
      .primary-button:disabled, .secondary-button:disabled { opacity: 0.5; cursor: not-allowed; }
      .link-button { background: none; border: 0; color: var(--color-brand-primary); text-decoration: underline; cursor: pointer; padding: 0; }
      .review { display: grid; gap: 12px; margin-bottom: 16px; }
      .review dt { font-weight: 600; font-size: 0.85rem; color: var(--color-ink-muted); }
      .review dd { margin: 0; }
      .summary ul { list-style: none; padding: 0; display: grid; gap: 8px; font-size: 0.9rem; margin-bottom: 16px; }
      .summary li { display: flex; justify-content: space-between; gap: 12px; }
      .totals { display: grid; gap: 8px; margin-bottom: 12px; }
      .totals div { display: flex; justify-content: space-between; }
      .totals dd { margin: 0; }
      .grand-total { font-weight: 700; border-top: 1px solid var(--color-border); padding-top: 8px; }
      .feedback.error { color: var(--color-accent-terracota); margin-top: 16px; }
      .test-card-hint summary { cursor: pointer; color: var(--color-brand-primary); font-size: 0.9rem; margin-bottom: var(--space-sm); }
      .state-message { text-align: center; padding: 48px 0; color: var(--color-ink-muted); }
    `,
  ],
})
export class CheckoutComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly checkout = inject(CheckoutService);
  private readonly destroyRef = inject(DestroyRef);
  readonly cart = inject(CartService);
  readonly formatArs = formatArs;

  readonly stepList: { id: Step; label: string }[] = [
    { id: 'contact', label: 'Contacto' },
    { id: 'delivery', label: 'Entrega' },
    { id: 'review', label: 'Revisión y pago' },
  ];

  readonly step = signal<Step>('contact');
  readonly stepIndex = computed(() => this.stepList.findIndex((s) => s.id === this.step()));
  readonly loading = signal(true);
  readonly method = signal<DeliveryMethod>('DELIVERY');
  readonly quote = signal<DeliveryQuote | null>(null);
  readonly quoting = signal(false);
  readonly pickupPoints = signal<PickupPoint[]>([]);
  readonly pickupLoading = signal(false);
  readonly pickupPointId = signal<string | null>(null);
  readonly stepError = signal<string | null>(null);
  readonly payError = signal<string | null>(null);
  readonly paying = signal(false);
  readonly remaining = signal<number | null>(null);
  readonly quotaExhausted = computed(() => this.remaining() === 0);

  readonly savedAddresses = computed<Address[]>(() => this.auth.user()?.addresses ?? []);
  readonly selectedPickup = computed(
    () => this.pickupPoints().find((p) => p.id === this.pickupPointId()) ?? null,
  );

  readonly shippingLabel = computed(() => {
    if (this.method() === 'PICKUP') return 'Gratis (retiro)';
    const q = this.quote();
    if (!q) return 'A calcular';
    return q.freeShipping ? 'Gratis' : formatArs(q.costArs);
  });

  /** Estimación para mostrar; el monto cobrado lo calcula el servidor. */
  readonly estimatedTotal = computed(() => {
    const goods = Number(this.cart.totals().total);
    const q = this.quote();
    const shipping = this.method() === 'DELIVERY' && q ? Number(q.costArs) : 0;
    return goods + shipping;
  });

  readonly contactForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    phone: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(30)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(180)]],
  });

  readonly addressForm = this.fb.nonNullable.group({
    street: ['', [Validators.required, Validators.maxLength(180)]],
    number: ['', [Validators.required, Validators.maxLength(30)]],
    apartment: ['', [Validators.maxLength(60)]],
    city: ['', [Validators.required, Validators.maxLength(100)]],
    province: ['', [Validators.required, Validators.maxLength(100)]],
    postalCode: ['', [Validators.required, Validators.pattern(POSTAL_CODE)]],
  });

  /** Clave de idempotencia: se reutiliza sólo si el pedido a enviar es idéntico. */
  private lastAttempt: { signature: string; key: string } | null = null;

  ngOnInit(): void {
    const user = this.auth.user();
    if (user) {
      this.contactForm.patchValue({
        name: [user.firstName, user.lastName].filter(Boolean).join(' '),
        phone: user.phone ?? '',
        email: user.email,
      });
      const preferred = user.addresses.find((a) => a.isDefault) ?? user.addresses[0];
      if (preferred) this.fillAddress(preferred);
    }

    // Cambiar el CP invalida la cotización anterior.
    this.addressForm.controls.postalCode.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.quote.set(null));

    // La ruta exige sesión, así que el cupo se puede pedir directamente.
    this.checkout.quota().subscribe({
      next: (quota) => this.remaining.set(quota.remaining),
      error: () => {},
    });

    this.cart.load().subscribe({
      next: () => this.loading.set(false),
      error: () => this.loading.set(false),
    });
  }

  invalid(form: AbstractControl, name: string): boolean {
    const control = form.get(name);
    return !!control && control.invalid && control.touched;
  }

  setMethod(method: DeliveryMethod): void {
    this.method.set(method);
    this.stepError.set(null);
    if (method === 'PICKUP' && this.pickupPoints().length === 0) {
      this.pickupLoading.set(true);
      this.checkout.pickupPoints().subscribe({
        next: (points) => {
          this.pickupPoints.set(points);
          this.pickupLoading.set(false);
        },
        error: () => {
          this.pickupLoading.set(false);
          this.stepError.set('No pudimos cargar los puntos de retiro.');
        },
      });
    }
  }

  useSaved(id: string): void {
    const address = this.savedAddresses().find((a) => a.id === id);
    if (address) this.fillAddress(address);
  }

  goDelivery(): void {
    if (this.contactForm.invalid) {
      this.contactForm.markAllAsTouched();
      return;
    }
    this.step.set('delivery');
  }

  requestQuote(): void {
    const control = this.addressForm.controls.postalCode;
    control.markAsTouched();
    if (control.invalid) return;
    this.quoting.set(true);
    this.stepError.set(null);
    this.checkout.quote(control.value.trim()).subscribe({
      next: (quote) => {
        this.quote.set(quote);
        this.quoting.set(false);
      },
      error: (err: unknown) => {
        this.quoting.set(false);
        this.stepError.set(apiErrorMessage(err, 'No pudimos calcular el envío.'));
      },
    });
  }

  goReview(): void {
    this.stepError.set(null);
    if (this.method() === 'DELIVERY') {
      if (this.addressForm.invalid) {
        this.addressForm.markAllAsTouched();
        return;
      }
      if (!this.quote()) {
        this.stepError.set('Calculá el envío antes de continuar.');
        return;
      }
    } else if (!this.pickupPointId()) {
      this.stepError.set('Elegí un punto de retiro.');
      return;
    }
    this.payError.set(null);
    this.step.set('review');
  }

  pay(): void {
    if (this.paying()) return;
    const body = this.buildRequest();
    this.paying.set(true);
    this.payError.set(null);

    this.checkout
      .createOrder(body, this.idempotencyKeyFor(body))
      .pipe(switchMap((order) => this.checkout.createPreference(order.id)))
      .subscribe({
        next: (preference) => {
          // Sale del sitio: el estado final se confirma al volver en /checkout/resultado.
          window.location.assign(preference.checkoutUrl);
        },
        error: (err: unknown) => {
          this.paying.set(false);
          this.payError.set(apiErrorMessage(err, 'No pudimos iniciar el pago. Intentá de nuevo.'));
        },
      });
  }

  private buildRequest(): CheckoutRequest {
    const contact = this.contactForm.getRawValue();
    const base = {
      deliveryMethod: this.method(),
      contactName: contact.name.trim(),
      contactPhone: contact.phone.trim(),
      contactEmail: contact.email.trim(),
    };
    if (this.method() === 'PICKUP') {
      return { ...base, pickupPointId: this.pickupPointId() ?? undefined };
    }
    const a = this.addressForm.getRawValue();
    return {
      ...base,
      address: {
        street: a.street.trim(),
        number: a.number.trim(),
        apartment: a.apartment.trim() || undefined,
        city: a.city.trim(),
        province: a.province.trim(),
        postalCode: a.postalCode.trim(),
      },
    };
  }

  private idempotencyKeyFor(body: CheckoutRequest): string {
    const signature = JSON.stringify([body, this.cart.totals().total, this.cart.itemCount()]);
    if (this.lastAttempt?.signature !== signature) {
      this.lastAttempt = { signature, key: crypto.randomUUID() };
    }
    return this.lastAttempt.key;
  }

  private fillAddress(a: Address): void {
    this.addressForm.patchValue({
      street: a.street,
      number: a.number,
      apartment: a.apartment ?? '',
      city: a.city,
      province: a.province,
      postalCode: a.postalCode,
    });
  }
}
