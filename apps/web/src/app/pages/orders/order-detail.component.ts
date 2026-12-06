import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  CheckoutService,
  ORDER_STATUS_LABEL,
  Order,
  SHIPMENT_STATUS_LABEL,
  formatCountdown,
  secondsUntil,
} from '../../core/checkout/checkout.service';
import { apiErrorMessage } from '../../core/api-error';
import { formatArs } from '../../core/money';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, DatePipe],
  template: `
    <section class="order-page">
      <a routerLink="/pedidos" class="back">← Mis pedidos</a>

      <div *ngIf="loading()" class="state-message" role="status">Cargando pedido…</div>
      <div *ngIf="error() && !order()" class="state-message" role="alert">{{ error() }}</div>

      <ng-container *ngIf="order() as o">
        <header class="head">
          <h1>Pedido #{{ o.id.slice(0, 8) }}</h1>
          <span class="badge" [attr.data-status]="o.status">{{ statusLabel(o.status) }}</span>
        </header>
        <p class="muted">Creado el {{ o.createdAt | date: 'dd/MM/yyyy HH:mm' }}</p>

        <div class="reserve" *ngIf="o.status === 'PENDING_PAYMENT'" role="status">
          <ng-container *ngIf="remaining() > 0; else expired">
            Tu stock está reservado por <strong>{{ countdown() }}</strong>. Completá el pago antes de que venza.
          </ng-container>
          <ng-template #expired>La reserva venció. Volvé a la bolsa para generar un pedido nuevo.</ng-template>
        </div>

        <div class="actions" *ngIf="o.status === 'PENDING_PAYMENT' && remaining() > 0">
          <button type="button" class="primary-button" [disabled]="busy()" (click)="pay(o)">
            {{ busy() ? 'Procesando…' : 'Pagar ahora' }}
          </button>
          <button type="button" class="link-button" [disabled]="busy()" (click)="cancel(o)">Cancelar pedido</button>
        </div>
        <p *ngIf="error() && order()" class="feedback error" role="alert">{{ error() }}</p>

        <div class="grid">
          <div class="block">
            <h2>Productos</h2>
            <ul class="items">
              <li *ngFor="let i of o.items">
                <img *ngIf="i.imageUrl" [src]="i.imageUrl" [alt]="i.productName" />
                <div>
                  <strong>{{ i.productName }}</strong>
                  <span class="muted">Talle {{ i.size }} · {{ i.color }} · × {{ i.quantity }}</span>
                </div>
                <span>{{ formatArs(i.lineTotalArs) }}</span>
              </li>
            </ul>
            <dl class="totals">
              <div><dt>Subtotal</dt><dd>{{ formatArs(o.subtotalArs) }}</dd></div>
              <div *ngIf="+o.discountArs > 0">
                <dt>Descuento<ng-container *ngIf="o.couponCode"> ({{ o.couponCode }})</ng-container></dt>
                <dd>−{{ formatArs(o.discountArs) }}</dd>
              </div>
              <div><dt>Envío</dt><dd>{{ +o.shippingArs > 0 ? formatArs(o.shippingArs) : 'Gratis' }}</dd></div>
              <div class="grand-total"><dt>Total</dt><dd>{{ formatArs(o.totalArs) }}</dd></div>
            </dl>
          </div>

          <div class="block">
            <h2>Entrega</h2>
            <p *ngIf="o.deliveryMethod === 'DELIVERY' && o.shippingAddress as a">
              Envío a {{ a.street }} {{ a.number }}<ng-container *ngIf="a.apartment">, {{ a.apartment }}</ng-container>,
              {{ a.city }}, {{ a.province }} ({{ a.postalCode }})
            </p>
            <p *ngIf="o.deliveryMethod === 'PICKUP'">Retiro en punto: {{ o.pickupPointId }}</p>
            <p class="muted">{{ o.contactName }} · {{ o.contactPhone }} · {{ o.contactEmail }}</p>

            <ng-container *ngIf="o.status === 'PAID' && o.shipment as s">
              <h3>Seguimiento</h3>
              <p><strong>{{ shipmentLabel(s.status) }}</strong></p>
              <p *ngIf="s.trackingCode" class="muted">Código: {{ s.trackingCode }}</p>
              <p *ngIf="s.estimatedDeliveryAt" class="muted">
                Entrega estimada: {{ s.estimatedDeliveryAt | date: 'dd/MM/yyyy' }}
              </p>
              <p class="demo-note">Seguimiento de demostración: no corresponde a un operador logístico real.</p>
            </ng-container>
          </div>
        </div>
      </ng-container>
    </section>
  `,
  styles: [
    `
      .order-page { max-width: 1000px; margin: 0 auto; padding: 32px 16px 56px; }
      .back { color: var(--color-brand-primary); font-size: 0.9rem; }
      .head { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-top: 16px; }
      h1 { font-family: var(--font-serif); font-size: 2rem; }
      h2 { font-size: 1.05rem; margin-bottom: 12px; }
      h3 { font-size: 0.95rem; margin: 16px 0 6px; }
      .badge { font-size: 0.78rem; padding: 4px 10px; border-radius: 999px; background: var(--color-canvas-subtle); color: var(--color-ink); }
      .badge[data-status='PAID'] { background: var(--color-brand-primary); color: var(--color-white); }
      .badge[data-status='CANCELLED'], .badge[data-status='EXPIRED'] { background: var(--color-accent-terracota); color: var(--color-white); }
      .muted { color: var(--color-ink-muted); font-size: 0.9rem; }
      .reserve { margin: 16px 0; padding: 12px 16px; border: 1px solid var(--color-sand); background: var(--color-canvas-subtle); border-radius: var(--radius-sm); }
      .actions { display: flex; gap: 20px; align-items: center; margin-bottom: 16px; }
      .primary-button { background: var(--color-brand-primary); color: var(--color-white); border: 0; border-radius: var(--radius-sm); padding: 12px 20px; cursor: pointer; }
      .primary-button:disabled { opacity: 0.5; cursor: not-allowed; }
      .link-button { background: none; border: 0; color: var(--color-brand-primary); text-decoration: underline; cursor: pointer; padding: 0; }
      .grid { display: grid; gap: 24px; margin-top: 16px; grid-template-columns: 1fr; }
      @media (min-width: 800px) { .grid { grid-template-columns: 3fr 2fr; } }
      .block { background: var(--color-white); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 20px; align-self: start; }
      .items { list-style: none; padding: 0; display: grid; gap: 12px; margin-bottom: 16px; }
      .items li { display: grid; grid-template-columns: 56px 1fr auto; gap: 12px; align-items: center; }
      .items li:not(:has(img)) { grid-template-columns: 1fr auto; }
      .items img { width: 56px; height: 70px; object-fit: cover; border-radius: var(--radius-sm); background: var(--color-canvas-subtle); }
      .items span.muted { display: block; }
      .totals { display: grid; gap: 8px; }
      .totals div { display: flex; justify-content: space-between; }
      .totals dd { margin: 0; }
      .grand-total { font-weight: 700; border-top: 1px solid var(--color-border); padding-top: 8px; }
      .demo-note { font-size: 0.8rem; color: var(--color-ink-faint); margin-top: 8px; }
      .feedback.error { color: var(--color-accent-terracota); margin-bottom: 12px; }
      .state-message { text-align: center; padding: 48px 0; color: var(--color-ink-muted); }
    `,
  ],
})
export class OrderDetailComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly checkout = inject(CheckoutService);
  readonly formatArs = formatArs;

  readonly order = signal<Order | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private readonly now = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;

  readonly remaining = computed(() => {
    const o = this.order();
    return o ? secondsUntil(o.expiresAt, this.now()) : 0;
  });
  readonly countdown = computed(() => formatCountdown(this.remaining()));

  statusLabel = (s: Order['status']): string => ORDER_STATUS_LABEL[s];
  shipmentLabel = (s: NonNullable<Order['shipment']>['status']): string => SHIPMENT_STATUS_LABEL[s];

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.checkout.getOrder(id).subscribe({
      next: (order) => {
        this.order.set(order);
        this.loading.set(false);
        this.startTicker();
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err, 'No encontramos ese pedido.'));
      },
    });
  }

  ngOnDestroy(): void {
    if (this.ticker) clearInterval(this.ticker);
  }

  pay(order: Order): void {
    this.busy.set(true);
    this.error.set(null);
    this.checkout.createPreference(order.id).subscribe({
      next: (preference) => window.location.assign(preference.checkoutUrl),
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos iniciar el pago.'));
      },
    });
  }

  cancel(order: Order): void {
    this.busy.set(true);
    this.error.set(null);
    this.checkout.cancelOrder(order.id).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.order.set({ ...order, ...updated, items: updated.items ?? order.items });
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos cancelar el pedido.'));
      },
    });
  }

  /** Actualiza la cuenta regresiva cada segundo y refresca la orden cuando vence. */
  private startTicker(): void {
    if (this.order()?.status !== 'PENDING_PAYMENT') return;
    this.ticker = setInterval(() => {
      this.now.set(Date.now());
      if (this.remaining() === 0 && this.ticker) {
        clearInterval(this.ticker);
        this.ticker = null;
        this.checkout.getOrder(this.order()!.id).subscribe({ next: (o) => this.order.set(o) });
      }
    }, 1000);
  }
}
