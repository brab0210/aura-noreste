import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { filter, switchMap, take } from 'rxjs';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CartLine, CartService } from '../../core/cart/cart.service';
import { CheckoutService } from '../../core/checkout/checkout.service';
import { TestCardComponent } from '../../shared/test-card/test-card.component';
import { apiErrorMessage } from '../../core/api-error';
import { FREE_SHIPPING_THRESHOLD_ARS, formatArs } from '../../core/money';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TestCardComponent],
  template: `
    <section class="cart-page">
      <header class="cart-head">
        <h1>Productos</h1>
      </header>

      <!-- Carga inicial sin datos previos: placeholders, no se muestra el resto del layout -->
      <div *ngIf="isLoading() && cart.lines().length === 0" class="loading-card" role="status" aria-live="polite">
        <span class="sr-only">Cargando tu carrito…</span>
        <div class="skeleton-row" aria-hidden="true"></div>
        <div class="skeleton-row" aria-hidden="true"></div>
      </div>

      <div *ngIf="!isLoading() && !error() && cart.lines().length === 0" class="empty-card">
        <svg class="empty-icon" viewBox="0 0 24 24" width="64" height="64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M2.5 4h2.4l2.3 10.6a1 1 0 0 0 1 .8h8.6a1 1 0 0 0 1-.76L19.5 8H6" />
          <path d="M8 11.5h10.5M9.2 14h8M7.4 8.6h11" />
          <circle cx="9.5" cy="19.4" r="1.3" />
          <circle cx="16.5" cy="19.4" r="1.3" />
        </svg>
        <div class="empty-text">
          <p class="empty-title">Tu carrito está vacío.</p>
          <p class="muted">Encontrá prendas en el catálogo y agregalas acá.</p>
        </div>
        <a class="pill-button empty-cta" routerLink="/">Explorar prendas</a>
      </div>

      <div *ngIf="cart.lines().length > 0" class="cart-layout">
        <section class="lines-card" aria-label="Productos en el carrito">
          <ul class="cart-lines">
            <li
              class="cart-line"
              *ngFor="let line of cart.lines(); trackBy: trackLine"
              [class.is-removing]="isRemoving(line)"
              [attr.aria-busy]="isRemoving(line)"
            >
              <a [routerLink]="['/producto', line.productSlug]" class="line-image" tabindex="-1" aria-hidden="true">
                <img *ngIf="line.imageUrl" [src]="line.imageUrl" [alt]="line.productName" />
              </a>

              <div class="line-info">
                <a [routerLink]="['/producto', line.productSlug]" class="line-name">{{ line.productName }}</a>
                <p class="line-meta">Talle {{ line.size }} · {{ line.color }}</p>

                <p *ngIf="line.stockIssue" class="stock-warning" role="alert">
                  Stock insuficiente: sólo quedan {{ line.stock }} unidades.
                </p>

                <div class="line-actions">
                  <div class="stepper" role="group" [attr.aria-label]="'Cantidad de ' + line.productName">
                    <button
                      type="button"
                      [disabled]="isRemoving(line) || displayQty(line) <= 1"
                      [attr.aria-label]="'Disminuir cantidad de ' + line.productName"
                      (click)="step(line, -1)"
                    >−</button>
                    <span class="stepper-value" aria-live="polite">{{ displayQty(line) }}</span>
                    <button
                      type="button"
                      [disabled]="isRemoving(line) || displayQty(line) >= maxFor(line)"
                      [attr.aria-label]="'Aumentar cantidad de ' + line.productName"
                      (click)="step(line, 1)"
                    >+</button>
                  </div>

                  <button
                    *ngIf="!isRemoving(line)"
                    type="button"
                    class="icon-action"
                    [attr.aria-label]="'Eliminar ' + line.productName"
                    (click)="remove(line)"
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M4 7h16M9 7V5h6v2M6 7l1 12h10l1-12" />
                    </svg>
                  </button>
                  <span *ngIf="isRemoving(line)" class="spinner" role="img" [attr.aria-label]="'Eliminando ' + line.productName"></span>
                </div>
              </div>

              <div class="line-price">
                <strong class="line-total">{{ formatArs(line.lineTotal) }}</strong>
                <span class="unit-price">{{ formatArs(line.unitPrice) }} c/u</span>
              </div>
            </li>
          </ul>
        </section>

        <aside class="summary" aria-labelledby="summary-title">
          <h2 id="summary-title" class="card-title">Resumen</h2>

          <div class="shipping-goal">
            <p *ngIf="remainingForFreeShipping() > 0; else freeShipping">
              Te faltan <strong>{{ formatArs(remainingForFreeShipping()) }}</strong> para envío gratis.
            </p>
            <ng-template #freeShipping>
              <p class="shipping-ok">Tenés envío gratis.</p>
            </ng-template>
            <div
              class="progress"
              role="progressbar"
              aria-label="Progreso hacia el envío gratis"
              aria-valuemin="0"
              aria-valuemax="100"
              [attr.aria-valuenow]="shippingProgress()"
            >
              <span [style.width.%]="shippingProgress()"></span>
            </div>
          </div>

          <form class="coupon-form" (ngSubmit)="applyCoupon()" *ngIf="!cart.totals().couponCode; else couponApplied">
            <label for="coupon">Cupón de descuento</label>
            <div class="coupon-row">
              <input id="coupon" name="coupon" [(ngModel)]="couponCode" maxlength="64" autocomplete="off" />
              <button type="submit" class="secondary-button" [disabled]="busy() || !couponCode.trim()">Aplicar</button>
            </div>
          </form>
          <ng-template #couponApplied>
            <p class="coupon-applied">
              Cupón <strong>{{ cart.totals().couponCode }}</strong>
              <button type="button" class="link-button" (click)="removeCoupon()">Quitar</button>
            </p>
          </ng-template>

          <dl class="totals">
            <div><dt>Subtotal</dt><dd>{{ formatArs(cart.totals().subtotal) }}</dd></div>
            <div *ngIf="+cart.totals().discountAmount > 0" class="discount">
              <dt>Descuento</dt><dd>−{{ formatArs(cart.totals().discountAmount) }}</dd>
            </div>
            <div class="grand-total"><dt>Total</dt><dd>{{ formatArs(cart.totals().total) }}</dd></div>
          </dl>

          <a class="pill-button full" routerLink="/checkout"
            [class.disabled]="cart.hasStockIssue() || quotaExhausted()"
            [attr.aria-disabled]="cart.hasStockIssue() || quotaExhausted()"
            [attr.tabindex]="cart.hasStockIssue() || quotaExhausted() ? -1 : null">
            {{ auth.isAuthenticated() ? 'Continuar al pago' : 'Iniciá sesión para pagar' }}
          </a>
          <p *ngIf="!auth.isAuthenticated()" class="muted note">Tu carrito se conserva al ingresar.</p>

          <p *ngIf="cart.hasStockIssue()" class="stock-warning" role="alert">
            Ajustá las cantidades marcadas antes de continuar.
          </p>

          <p *ngIf="quotaExhausted(); else testCardHint" class="stock-warning" role="alert">
            Ya usaste tus 2 compras de prueba.
          </p>
          <ng-template #testCardHint>
            <details class="test-card-hint">
              <summary>¿Vas a probar la compra? Ver datos de la tarjeta de prueba</summary>
              <app-test-card [remaining]="remaining()" />
            </details>
          </ng-template>
        </aside>
      </div>

      <p class="sr-only" role="status" aria-live="polite">{{ message() }}</p>
      <p *ngIf="error()" class="feedback error" role="alert">{{ error() }}</p>

      <dialog #testCardDialog class="test-card-dialog" aria-labelledby="test-card-title" (close)="markTestCardSeen()">
        <h2 id="test-card-title" class="card-title">Probá el checkout</h2>
        <app-test-card [remaining]="remaining()" />
        <button type="button" class="pill-button full" (click)="testCardDialog.close()">Entendido</button>
      </dialog>
    </section>
  `,
  styles: [
    `
      .cart-page {
        width: var(--wrap);
        margin-inline: auto;
        padding: var(--space-xl) 0 var(--space-3xl);
      }
      .cart-head {
        display: flex;
        align-items: baseline;
        gap: var(--space-md);
        flex-wrap: wrap;
        margin-bottom: var(--space-lg);
      }
      h1 {
        font-family: var(--font-serif);
        font-size: var(--fs-h2);
        line-height: 1.05;
        letter-spacing: -0.02em;
      }
      .cart-count { color: var(--color-ink-muted); font-size: 0.95rem; }
      .card-title { font-size: 1.05rem; font-weight: 600; margin-bottom: var(--space-md); }

      .cart-layout {
        display: grid;
        gap: var(--space-lg);
        grid-template-columns: 1fr;
        align-items: start;
      }
      @media (min-width: 900px) {
        .cart-layout { grid-template-columns: minmax(0, 1fr) 340px; }
        .summary { position: sticky; top: 96px; }
      }

      .lines-card, .summary, .loading-card, .empty-card {
        background: var(--color-white);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-lg);
        padding: var(--space-lg);
      }
      .lines-card { padding-block: var(--space-md); }
      .lines-card .card-title { padding-inline: var(--space-sm); margin-bottom: var(--space-sm); }

      .cart-lines { list-style: none; }
      .cart-line {
        display: grid;
        grid-template-columns: 104px minmax(0, 1fr) auto;
        gap: var(--space-md);
        padding: var(--space-md) var(--space-sm);
        border-top: 1px solid var(--color-border);
      }
      .line-image img {
        width: 104px;
        height: 104px;
        object-fit: cover;
        border-radius: var(--radius-md);
        background: var(--color-canvas-subtle);
      }
      .line-name {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        font-weight: 500;
        line-height: 1.35;
        color: var(--color-ink);
      }
      .line-name:hover { text-decoration: underline; text-underline-offset: 3px; }
      .line-meta { color: var(--color-ink-muted); font-size: 0.85rem; margin-top: 2px; }
      .line-actions { display: flex; align-items: center; gap: var(--space-sm); margin-top: var(--space-sm); flex-wrap: wrap; }

      .stepper {
        display: inline-flex;
        align-items: center;
        border: 1px solid var(--color-border);
        border-radius: var(--radius-pill);
        height: 40px;
        background: var(--color-white);
      }
      .stepper button {
        width: 40px;
        height: 40px;
        border: 0;
        background: none;
        color: var(--color-brand-primary);
        font-size: 1.2rem;
        border-radius: var(--radius-pill);
        cursor: pointer;
        transition: background-color 0.2s var(--ease-out);
      }
      .stepper button:hover:not(:disabled) { background: var(--color-canvas-subtle); }
      .stepper button:disabled { color: var(--color-ink-faint); cursor: not-allowed; }
      .stepper-value { min-width: 36px; text-align: center; font-weight: 600; font-variant-numeric: tabular-nums; }

      .icon-action {
        width: 40px;
        height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        background: none;
        border-radius: var(--radius-pill);
        color: var(--color-ink-muted);
        cursor: pointer;
        transition: color 0.2s var(--ease-out), background-color 0.2s var(--ease-out);
      }
      .icon-action:hover:not(:disabled) { color: var(--color-accent-terracota); background: var(--color-canvas-subtle); }
      .icon-action:disabled { opacity: 0.5; cursor: not-allowed; }

      .cart-line { transition: opacity 0.2s var(--ease-out); }
      .cart-line.is-removing { opacity: 0.55; }
      .spinner {
        flex: none;
        width: 18px;
        height: 18px;
        margin: 11px;
        border: 2px solid var(--color-border);
        border-top-color: var(--color-brand-primary);
        border-radius: 50%;
        animation: cart-spin 0.8s linear infinite;
      }
      @keyframes cart-spin { to { transform: rotate(360deg); } }
      .line-price { text-align: right; display: grid; gap: 2px; align-content: start; }
      .line-total { font-size: 1.15rem; font-weight: 600; font-variant-numeric: tabular-nums; }
      .unit-price { color: var(--color-ink-muted); font-size: 0.8rem; }

      .summary .muted, .muted { color: var(--color-ink-muted); font-size: 0.9rem; }
      .note { margin-top: var(--space-sm); text-align: center; }

      .shipping-goal p { font-size: 0.92rem; }
      .shipping-ok { color: var(--color-brand-primary); font-weight: 600; }
      .progress {
        margin-top: var(--space-sm);
        height: 6px;
        border-radius: var(--radius-pill);
        background: var(--color-canvas-subtle);
        overflow: hidden;
      }
      .progress span {
        display: block;
        height: 100%;
        background: var(--color-brand-primary);
        border-radius: inherit;
        transition: width 0.4s var(--ease-out);
      }

      .coupon-form { margin-top: var(--space-lg); }
      .coupon-form label { display: block; font-size: 0.85rem; margin-bottom: 6px; color: var(--color-ink-muted); }
      .coupon-row { display: flex; gap: 8px; }
      .coupon-row input {
        flex: 1;
        min-width: 0;
        padding: 10px 12px;
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        font-family: var(--font-sans);
        text-transform: uppercase;
        background: var(--color-white);
      }
      .coupon-row input:focus { border-color: var(--color-brand-primary); outline: none; }
      .secondary-button {
        border: 1px solid var(--color-brand-primary);
        background: none;
        color: var(--color-brand-primary);
        border-radius: var(--radius-pill);
        padding: 0 16px;
        min-height: 40px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.2s var(--ease-out);
      }
      .secondary-button:hover:not(:disabled) { background: var(--color-canvas-subtle); }
      .secondary-button:disabled { opacity: 0.5; cursor: not-allowed; }
      .coupon-applied { margin-top: var(--space-lg); font-size: 0.92rem; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }

      .totals { margin-top: var(--space-lg); display: grid; gap: 10px; font-size: 0.95rem; }
      .totals div { display: flex; justify-content: space-between; }
      .totals dd { margin: 0; font-variant-numeric: tabular-nums; }
      .totals .discount dd { color: var(--color-brand-primary); }
      .grand-total {
        font-weight: 700;
        font-size: 1.1rem;
        border-top: 1px solid var(--color-border);
        padding-top: 12px;
        margin-top: 4px;
      }

      .pill-button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 48px;
        padding: 0 24px;
        border-radius: var(--radius-pill);
        background: var(--color-brand-primary);
        color: var(--color-white);
        font-weight: 600;
        border: 0;
        cursor: pointer;
        text-decoration: none;
        transition: background-color 0.2s var(--ease-out), transform 0.15s var(--ease-out);
      }
      .pill-button:hover:not(.disabled) { background: var(--color-brand-hover); }
      .pill-button:active:not(.disabled) { transform: scale(0.98); }
      .pill-button.full { display: flex; width: 100%; margin-top: var(--space-lg); }
      .pill-button.disabled { opacity: 0.5; pointer-events: none; }
      .pill-button:focus-visible, .stepper button:focus-visible, .icon-action:focus-visible, .secondary-button:focus-visible, .link-button:focus-visible {
        outline: 2px solid var(--color-brand-primary);
        outline-offset: 2px;
      }

      .link-button {
        background: none;
        border: 0;
        color: var(--color-brand-primary);
        text-decoration: underline;
        cursor: pointer;
        padding: 0;
        font: inherit;
      }
      .stock-warning { color: var(--color-accent-terracota); font-size: 0.85rem; margin-top: 6px; }
      .summary .stock-warning { margin-top: var(--space-md); }
      .test-card-hint { margin-top: var(--space-md); }
      .test-card-hint summary { cursor: pointer; color: var(--color-brand-primary); font-size: 0.9rem; margin-bottom: var(--space-sm); }
      .test-card-dialog { margin: auto; width: min(420px, 100% - 2 * var(--space-md)); border: 1px solid var(--color-border); border-radius: var(--radius-md); background: var(--color-white); padding: var(--space-lg); box-shadow: var(--shadow-md); }
      .test-card-dialog::backdrop { background: color-mix(in srgb, var(--color-ink) 50%, transparent); }
      .test-card-dialog h2 { margin-bottom: var(--space-sm); }
      .feedback { margin-top: var(--space-md); }
      .feedback.error { color: var(--color-accent-terracota); }
      .feedback.ok { color: var(--color-brand-primary); }

      .loading-card { display: grid; gap: var(--space-md); }
      .skeleton-row {
        height: 120px;
        border-radius: var(--radius-md);
        background: var(--color-canvas-subtle);
      }
      .empty-card {
        display: flex;
        align-items: center;
        gap: var(--space-lg);
        padding: var(--space-lg) var(--space-xl);
        flex-wrap: wrap;
      }
      .empty-icon { flex: none; color: var(--color-ink); }
      .empty-text { flex: 1; min-width: 220px; }
      .empty-title { font-size: 1.15rem; font-weight: 600; margin-bottom: 4px; }
      .empty-cta { flex: none; }
      @media (max-width: 600px) {
        .empty-card { padding: var(--space-lg); }
        .empty-cta { width: 100%; }
      }

      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

      @media (max-width: 600px) {
        .cart-line { grid-template-columns: 88px minmax(0, 1fr); padding-inline: 0; }
        .cart-line .line-image img { width: 88px; height: 88px; }
        .line-price {
          grid-column: 2;
          text-align: left;
          grid-template-columns: auto auto;
          justify-content: space-between;
          align-items: baseline;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .stepper button, .icon-action, .pill-button, .progress span, .cart-line { transition: none; }
        .spinner { animation-duration: 2s; }
      }
    `,
  ],
})
export class CartComponent implements OnInit, OnDestroy {
  static readonly DEBOUNCE_MS = 500;

  readonly cart = inject(CartService);
  readonly auth = inject(AuthService);
  readonly formatArs = formatArs;
  private readonly checkout = inject(CheckoutService);
  private readonly testCardDialog = viewChild<ElementRef<HTMLDialogElement>>('testCardDialog');
  readonly remaining = signal<number | null>(null);
  readonly quotaExhausted = computed(() => this.remaining() === 0);
  private readonly pendingQty = signal<Record<string, number>>({});
  readonly removingIds = signal<ReadonlySet<string>>(new Set());
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  couponCode = '';
  readonly isLoading = signal(true);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly remainingForFreeShipping = computed(() =>
    Math.max(0, FREE_SHIPPING_THRESHOLD_ARS - Number(this.cart.totals().subtotal)),
  );

  readonly shippingProgress = computed(() =>
    Math.min(100, Math.round((Number(this.cart.totals().subtotal) / FREE_SHIPPING_THRESHOLD_ARS) * 100)),
  );

  constructor() {
    // El cupo requiere sesión, que puede restaurarse después de crear el componente.
    toObservable(this.auth.isAuthenticated)
      .pipe(
        filter(Boolean),
        take(1),
        switchMap(() => this.checkout.quota()),
        takeUntilDestroyed(),
      )
      .subscribe({
        next: (quota) => this.remaining.set(quota.remaining),
        error: () => {},
      });

    // Primera visita con productos: muestra los datos de la tarjeta de prueba.
    effect(() => {
      const dialog = this.testCardDialog()?.nativeElement;
      if (!dialog || dialog.open || !this.auth.initialized()) return;
      if (this.cart.lines().length === 0 || this.quotaExhausted()) return;
      if (localStorage.getItem(this.testCardSeenKey())) return;
      dialog.showModal();
    });
  }

  markTestCardSeen(): void {
    localStorage.setItem(this.testCardSeenKey(), '1');
  }

  private testCardSeenKey(): string {
    return `aura.testCardSeen.${this.auth.user()?.id ?? 'guest'}`;
  }

  /** Hasta el stock de la variante (máx. 10), sin ocultar la cantidad actual del ítem. */
  maxFor(line: CartLine): number {
    return Math.max(Math.min(line.stock, 10), line.quantity);
  }

  ngOnInit(): void {
    this.cart.load().subscribe({
      next: () => this.isLoading.set(false),
      error: (err: unknown) => {
        this.isLoading.set(false);
        // 404 = todavía no hay carrito para este visitante: se muestra como vacío.
        if (err instanceof HttpErrorResponse && err.status === 404) return;
        this.error.set('No pudimos cargar tu bolsa. Intentá de nuevo.');
      },
    });
  }

  trackLine(_: number, line: CartLine): string {
    return line.itemId;
  }

  /** Cantidad mostrada: la pendiente de enviar (debounce) o la del servidor. */
  displayQty(line: CartLine): number {
    return this.pendingQty()[line.itemId] ?? line.quantity;
  }

  /** Cambia la cantidad en pantalla al instante y envía sólo tras una pausa de DEBOUNCE_MS. */
  step(line: CartLine, delta: number): void {
    const next = Math.min(this.maxFor(line), Math.max(1, this.displayQty(line) + delta));
    if (next === this.displayQty(line)) return;
    this.pendingQty.update((p) => ({ ...p, [line.itemId]: next }));
    this.clearTimer(line.itemId);
    this.timers.set(
      line.itemId,
      setTimeout(() => this.commitQty(line.itemId), CartComponent.DEBOUNCE_MS),
    );
  }

  isRemoving(line: CartLine): boolean {
    return this.removingIds().has(line.itemId);
  }

  /** La línea queda con spinner hasta que el servidor confirma: los totales cambian recién ahí. */
  remove(line: CartLine): void {
    if (this.isRemoving(line)) return;
    this.clearTimer(line.itemId);
    this.clearPending(line.itemId);
    this.error.set(null);
    this.message.set(null);
    this.setRemoving(line.itemId, true);
    this.cart.removeItem(line.itemId).subscribe({
      next: () => {
        this.setRemoving(line.itemId, false);
        this.message.set('Producto eliminado.');
      },
      error: (err: unknown) => {
        this.setRemoving(line.itemId, false);
        this.error.set(apiErrorMessage(err, 'No pudimos eliminar el producto.'));
        this.cart.load().subscribe({ error: () => {} });
      },
    });
  }

  private setRemoving(itemId: string, on: boolean): void {
    this.removingIds.update((s) => {
      const next = new Set(s);
      if (on) next.add(itemId);
      else next.delete(itemId);
      return next;
    });
  }

  ngOnDestroy(): void {
    // Si se sale de la página antes de que venza el debounce, la cantidad igual se guarda.
    for (const itemId of [...this.timers.keys()]) {
      this.clearTimer(itemId);
      this.commitQty(itemId);
    }
  }

  private commitQty(itemId: string): void {
    this.timers.delete(itemId);
    const qty = this.pendingQty()[itemId];
    const line = this.cart.lines().find((l) => l.itemId === itemId);
    if (qty === undefined || !line || qty === line.quantity) {
      this.clearPending(itemId);
      return;
    }
    this.cart.updateItem(itemId, qty).subscribe({
      next: () => {
        // Sólo limpia si no hubo otro cambio mientras viajaba la request.
        if (this.pendingQty()[itemId] === qty) this.clearPending(itemId);
        this.message.set('Cantidad actualizada.');
      },
      error: (err: unknown) => {
        this.clearPending(itemId);
        this.error.set(apiErrorMessage(err, 'No pudimos actualizar la cantidad.'));
        this.cart.load().subscribe({ error: () => {} });
      },
    });
  }

  private clearTimer(itemId: string): void {
    const t = this.timers.get(itemId);
    if (t !== undefined) {
      clearTimeout(t);
      this.timers.delete(itemId);
    }
  }

  private clearPending(itemId: string): void {
    this.pendingQty.update((p) => {
      const { [itemId]: _, ...rest } = p;
      return rest;
    });
  }

  applyCoupon(): void {
    const code = this.couponCode.trim();
    if (!code) return;
    this.run(this.cart.applyCoupon(code), 'Cupón aplicado.', 'El cupón no es válido.', () => (this.couponCode = ''));
  }

  removeCoupon(): void {
    this.run(this.cart.removeCoupon(), 'Cupón quitado.', 'No pudimos quitar el cupón.');
  }

  private run(
    request: ReturnType<CartService['removeCoupon']>,
    ok: string,
    fail: string,
    onSuccess?: () => void,
  ): void {
    this.busy.set(true);
    this.message.set(null);
    this.error.set(null);
    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.message.set(ok);
        onSuccess?.();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, fail));
        // Re-sincroniza las cantidades con el servidor para que los controles vuelvan al valor real.
        this.cart.load().subscribe({ error: () => {} });
      },
    });
  }
}
