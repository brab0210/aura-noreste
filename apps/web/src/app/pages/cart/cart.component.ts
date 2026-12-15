import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CartLine, CartService } from '../../core/cart/cart.service';
import { apiErrorMessage } from '../../core/api-error';
import { FREE_SHIPPING_THRESHOLD_ARS, formatArs } from '../../core/money';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="cart-page">
      <h1>Bolsa de compras</h1>

      <div *ngIf="isLoading()" class="state-message" role="status">Cargando tu bolsa…</div>

      <div *ngIf="!isLoading() && !error() && cart.lines().length === 0" class="state-message">
        <p>Tu carrito está vacío.</p>
        <a class="primary-button" routerLink="/">Explorar prendas</a>
      </div>

      <div *ngIf="cart.lines().length > 0" class="cart-layout">
        <ul class="cart-lines" aria-label="Productos en la bolsa">
          <li class="cart-line" *ngFor="let line of cart.lines()">
            <a [routerLink]="['/producto', line.productSlug]" class="line-image" tabindex="-1" aria-hidden="true">
              <img *ngIf="line.imageUrl" [src]="line.imageUrl" [alt]="line.productName" />
            </a>

            <div class="line-info">
              <a [routerLink]="['/producto', line.productSlug]" class="line-name">
                {{ line.productName }}
              </a>
              <p class="line-meta">Talle {{ line.size }} · {{ line.color }}</p>
              <p class="line-price">{{ formatArs(line.unitPrice) }} c/u</p>

              <p *ngIf="line.stockIssue" class="stock-warning" role="alert">
                Stock insuficiente: sólo quedan {{ line.stock }} unidades.
              </p>

              <div class="line-actions">
                <label class="qty">
                  <span class="sr-only">Cantidad de {{ line.productName }}</span>
                  <select
                    [disabled]="busy()"
                    (change)="changeQuantity(line, $any($event.target).value)"
                  >
                    <option *ngFor="let n of optionsFor(line)" [value]="n" [selected]="n === line.quantity">{{ n }}</option>
                  </select>
                </label>
                <button type="button" class="link-button" [disabled]="busy()" (click)="remove(line)">
                  Eliminar
                </button>
              </div>
            </div>

            <strong class="line-total">{{ formatArs(line.lineTotal) }}</strong>
          </li>
        </ul>

        <aside class="summary" aria-label="Resumen de compra">
          <h2>Resumen</h2>

          <p class="free-shipping" *ngIf="remainingForFreeShipping() > 0; else freeShipping">
            Te faltan {{ formatArs(remainingForFreeShipping()) }} para envío gratis.
          </p>
          <ng-template #freeShipping>
            <p class="free-shipping ok">Tenés envío gratis.</p>
          </ng-template>

          <form class="coupon-form" (ngSubmit)="applyCoupon()" *ngIf="!cart.totals().couponCode; else couponApplied">
            <label for="coupon">Cupón de descuento</label>
            <div class="coupon-row">
              <input id="coupon" name="coupon" [(ngModel)]="couponCode" maxlength="64" autocomplete="off" />
              <button type="submit" [disabled]="busy() || !couponCode.trim()">Aplicar</button>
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
            <div *ngIf="+cart.totals().discountAmount > 0">
              <dt>Descuento</dt><dd>−{{ formatArs(cart.totals().discountAmount) }}</dd>
            </div>
            <div class="grand-total"><dt>Total</dt><dd>{{ formatArs(cart.totals().total) }}</dd></div>
          </dl>

          <a class="primary-button full" routerLink="/checkout"
            [class.disabled]="cart.hasStockIssue()"
            [attr.aria-disabled]="cart.hasStockIssue()"
            [attr.tabindex]="cart.hasStockIssue() ? -1 : null">
            {{ auth.isAuthenticated() ? 'Continuar al pago' : 'Iniciá sesión para pagar' }}
          </a>
          <p *ngIf="!auth.isAuthenticated()" class="muted">Tu bolsa se conserva al ingresar.</p>

          <p *ngIf="cart.hasStockIssue()" class="stock-warning" role="alert">
            Ajustá las cantidades marcadas antes de continuar.
          </p>
        </aside>
      </div>

      <p *ngIf="message()" class="feedback ok" role="status">{{ message() }}</p>
      <p *ngIf="error()" class="feedback error" role="alert">{{ error() }}</p>
    </section>
  `,
  styles: [
    `
      .cart-page { max-width: 1100px; margin: 0 auto; padding: 32px 16px; }
      h1 { font-family: var(--font-serif); font-size: 2.2rem; margin-bottom: 24px; }
      .cart-layout { display: grid; gap: 32px; grid-template-columns: 1fr; }
      @media (min-width: 900px) { .cart-layout { grid-template-columns: 2fr 1fr; } }
      .cart-lines { list-style: none; border-top: 1px solid var(--color-border); }
      .cart-line {
        display: grid; grid-template-columns: 96px 1fr auto; gap: 16px;
        padding: 16px 0; border-bottom: 1px solid var(--color-border);
      }
      .line-image img { width: 96px; height: 120px; object-fit: cover; border-radius: var(--radius-sm); background: var(--color-canvas-subtle); }
      .line-name { font-weight: 600; }
      .line-meta, .line-price, .muted { color: var(--color-ink-muted); font-size: 0.9rem; }
      .line-actions { display: flex; gap: 16px; align-items: center; margin-top: 8px; }
      select { padding: 6px 8px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); background: var(--color-white); }
      .line-total { font-size: 1rem; }
      .summary { background: var(--color-white); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 24px; align-self: start; }
      .summary h2 { font-size: 1.1rem; margin-bottom: 12px; }
      .free-shipping { font-size: 0.9rem; margin-bottom: 16px; }
      .free-shipping.ok { color: var(--color-brand-primary); font-weight: 600; }
      .coupon-form label { display: block; font-size: 0.85rem; margin-bottom: 6px; }
      .coupon-row { display: flex; gap: 8px; }
      .coupon-row input { flex: 1; padding: 8px 10px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); text-transform: uppercase; }
      .coupon-row button, .primary-button { background: var(--color-brand-primary); color: var(--color-white); border: 0; border-radius: var(--radius-sm); padding: 10px 16px; cursor: pointer; }
      .primary-button.full { display: block; width: 100%; margin-top: 16px; text-align: center; text-decoration: none; }
      .primary-button.disabled { opacity: 0.5; pointer-events: none; }
      .primary-button:disabled, .coupon-row button:disabled { opacity: 0.5; cursor: not-allowed; }
      .coupon-applied { font-size: 0.9rem; display: flex; gap: 8px; align-items: center; }
      .totals { margin-top: 16px; display: grid; gap: 8px; }
      .totals div { display: flex; justify-content: space-between; }
      .totals dd { margin: 0; }
      .grand-total { font-weight: 700; border-top: 1px solid var(--color-border); padding-top: 8px; }
      .link-button { background: none; border: 0; color: var(--color-brand-primary); text-decoration: underline; cursor: pointer; padding: 0; }
      .stock-warning { color: var(--color-accent-terracota); font-size: 0.9rem; margin-top: 4px; }
      .feedback { margin-top: 16px; }
      .feedback.error { color: var(--color-accent-terracota); }
      .feedback.ok { color: var(--color-brand-primary); }
      .state-message { text-align: center; padding: 48px 0; color: var(--color-ink-muted); }
      .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    `,
  ],
})
export class CartComponent implements OnInit {
  readonly cart = inject(CartService);
  readonly auth = inject(AuthService);
  readonly formatArs = formatArs;
  /** Hasta el stock de la variante (máx. 10), sin ocultar la cantidad actual del ítem. */
  optionsFor(line: CartLine): number[] {
    const max = Math.max(Math.min(line.stock, 10), line.quantity);
    return Array.from({ length: max }, (_, i) => i + 1);
  }

  couponCode = '';
  readonly isLoading = signal(true);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly remainingForFreeShipping = computed(() =>
    Math.max(0, FREE_SHIPPING_THRESHOLD_ARS - Number(this.cart.totals().subtotal)),
  );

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

  changeQuantity(line: CartLine, value: string): void {
    this.run(this.cart.updateItem(line.itemId, Number(value)), 'Cantidad actualizada.', 'No pudimos actualizar la cantidad.');
  }

  remove(line: CartLine): void {
    this.run(this.cart.removeItem(line.itemId), 'Producto eliminado.', 'No pudimos eliminar el producto.');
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
        // Re-sincroniza las cantidades con el servidor para que los selects vuelvan al valor real.
        this.cart.load().subscribe({ error: () => {} });
      },
    });
  }
}
