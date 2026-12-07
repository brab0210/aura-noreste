import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CartService } from '../../core/cart/cart.service';
import { CheckoutService, PaymentSync } from '../../core/checkout/checkout.service';

type Outcome = 'checking' | 'approved' | 'pending' | 'rejected' | 'cancelled' | 'error';

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 6;
const REDIRECT_DELAY_MS = 4000;

/**
 * Pantalla de retorno de Mercado Pago. El resultado se decide consultando al
 * servidor (que consulta al proveedor), nunca por los parámetros de la URL.
 */
@Component({
  selector: 'app-checkout-result',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="result-page" aria-live="polite">
      <ng-container [ngSwitch]="outcome()">
        <div *ngSwitchCase="'checking'" class="card" role="status">
          <h1>Confirmando tu pago…</h1>
          <p class="muted">Estamos consultando a Mercado Pago. No cierres esta pestaña.</p>
        </div>

        <div *ngSwitchCase="'approved'" class="card ok">
          <h1>¡Pago aprobado!</h1>
          <p>Recibimos tu pago y ya estamos preparando tu pedido.</p>
          <p class="muted">En unos segundos te llevamos a Mis pedidos.</p>
          <ng-container *ngTemplateOutlet="actions"></ng-container>
        </div>

        <div *ngSwitchCase="'pending'" class="card">
          <h1>Pago en proceso</h1>
          <p>Mercado Pago todavía está acreditando el pago. Te mostramos el estado actualizado en tu pedido apenas se confirme.</p>
          <button type="button" class="secondary-button" [disabled]="polling()" (click)="check()">Volver a consultar</button>
          <ng-container *ngTemplateOutlet="actions"></ng-container>
        </div>

        <div *ngSwitchCase="'rejected'" class="card warn">
          <h1>El pago no se completó</h1>
          <p>No se concretó el cobro. Tu reserva sigue vigente hasta que venza: podés intentar de nuevo desde tu pedido.</p>
          <ng-container *ngTemplateOutlet="actions"></ng-container>
        </div>

        <div *ngSwitchCase="'cancelled'" class="card warn">
          <h1>El pedido ya no está disponible</h1>
          <p>La reserva venció o el pedido fue cancelado. Volvé a la bolsa para generar uno nuevo.</p>
          <a class="primary-button" routerLink="/carrito">Ir a la bolsa</a>
        </div>

        <div *ngSwitchCase="'error'" class="card warn" role="alert">
          <h1>No pudimos confirmar el pago</h1>
          <p>{{ errorMessage() }}</p>
          <button type="button" class="secondary-button" (click)="check()">Reintentar</button>
          <ng-container *ngTemplateOutlet="actions"></ng-container>
        </div>
      </ng-container>

      <ng-template #actions>
        <div class="actions">
          <a *ngIf="orderId()" class="primary-button" [routerLink]="['/pedidos', orderId()]">Ver mi pedido</a>
          <a class="link-button" routerLink="/">Seguir comprando</a>
        </div>
      </ng-template>
    </section>
  `,
  styles: [
    `
      .result-page { max-width: 560px; margin: 0 auto; padding: 48px 16px; }
      .card { background: var(--color-white); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 32px; text-align: center; display: grid; gap: 16px; justify-items: center; }
      .card.ok { border-color: var(--color-brand-primary); }
      .card.warn { border-color: var(--color-accent-terracota); }
      h1 { font-family: var(--font-serif); font-size: 2rem; }
      .muted { color: var(--color-ink-muted); }
      .actions { display: flex; gap: 20px; align-items: center; margin-top: 8px; }
      .primary-button { background: var(--color-brand-primary); color: var(--color-white); border-radius: var(--radius-sm); padding: 12px 20px; text-decoration: none; }
      .secondary-button { background: var(--color-white); color: var(--color-brand-primary); border: 1px solid var(--color-brand-primary); border-radius: var(--radius-sm); padding: 10px 16px; cursor: pointer; }
      .secondary-button:disabled { opacity: 0.5; cursor: not-allowed; }
      .link-button { color: var(--color-brand-primary); text-decoration: underline; }
    `,
  ],
})
export class CheckoutResultComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly checkout = inject(CheckoutService);
  private readonly cart = inject(CartService);

  readonly orderId = signal<string | null>(null);
  readonly outcome = signal<Outcome>('checking');
  readonly polling = signal(false);
  readonly errorMessage = signal('Intentá de nuevo en unos segundos.');
  /** Lo que informó la URL de retorno: sólo orienta el mensaje mientras se confirma. */
  private hint: string | null = null;
  private pollCount = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private redirectTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const id = params.get('orderId');
    this.hint = params.get('result');
    this.orderId.set(id);
    if (!id) {
      this.outcome.set('error');
      this.errorMessage.set('Falta el identificador del pedido.');
      return;
    }
    this.check();
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.redirectTimer) clearTimeout(this.redirectTimer);
  }

  check(): void {
    const id = this.orderId();
    if (!id) return;
    if (this.timer) clearTimeout(this.timer);
    this.polling.set(true);
    this.checkout.syncPayment(id).subscribe({
      next: (sync) => {
        this.polling.set(false);
        this.apply(sync);
      },
      error: () => {
        this.polling.set(false);
        this.outcome.set('error');
        this.errorMessage.set('No pudimos consultar el estado del pago. Tu pedido sigue guardado en "Mis pedidos".');
      },
    });
  }

  private apply(sync: PaymentSync): void {
    switch (sync.orderStatus) {
      case 'PAID':
        this.outcome.set('approved');
        // La orden pagada vacía la bolsa en el servidor: se refleja en el encabezado.
        this.cart.load().subscribe({ error: () => this.cart.reset() });
        this.redirectTimer = setTimeout(
          () => void this.router.navigate(['/pedidos']),
          REDIRECT_DELAY_MS,
        );
        return;
      case 'CANCELLED':
      case 'EXPIRED':
        this.outcome.set('cancelled');
        return;
      default:
        break;
    }

    if (sync.paymentStatus === 'REJECTED' || sync.paymentStatus === 'CANCELLED') {
      this.outcome.set('rejected');
      return;
    }
    if (this.hint === 'failure' && sync.paymentStatus === 'PENDING') {
      this.outcome.set('rejected');
      return;
    }

    this.outcome.set('pending');
    if (this.pollCount < MAX_POLLS) {
      this.pollCount += 1;
      this.timer = setTimeout(() => this.check(), POLL_INTERVAL_MS);
    }
  }
}
