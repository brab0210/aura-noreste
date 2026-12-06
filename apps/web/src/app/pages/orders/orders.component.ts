import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { CheckoutService, ORDER_STATUS_LABEL, Order } from '../../core/checkout/checkout.service';
import { formatArs } from '../../core/money';

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [CommonModule, RouterLink, DatePipe],
  template: `
    <section class="orders-page">
      <h1>Mis pedidos</h1>

      <div *ngIf="loading()" class="state-message" role="status">Cargando pedidos…</div>
      <div *ngIf="error()" class="state-message" role="alert">{{ error() }}</div>

      <div *ngIf="!loading() && !error() && orders().length === 0" class="state-message">
        <p>Todavía no hiciste ningún pedido.</p>
        <a class="primary-button" routerLink="/">Explorar prendas</a>
      </div>

      <ul class="list" *ngIf="orders().length > 0">
        <li *ngFor="let o of orders()">
          <a [routerLink]="['/pedidos', o.id]" class="row">
            <span>
              <strong>#{{ o.id.slice(0, 8) }}</strong>
              <small>{{ o.createdAt | date: 'dd/MM/yyyy HH:mm' }} · {{ unitCount(o) }} prenda(s)</small>
            </span>
            <span class="badge" [attr.data-status]="o.status">{{ label(o.status) }}</span>
            <strong>{{ formatArs(o.totalArs) }}</strong>
          </a>
        </li>
      </ul>
    </section>
  `,
  styles: [
    `
      .orders-page { max-width: 800px; margin: 0 auto; padding: 32px 16px 56px; }
      h1 { font-family: var(--font-serif); font-size: 2.2rem; margin-bottom: 24px; }
      .list { list-style: none; padding: 0; display: grid; gap: 12px; }
      .row { display: grid; grid-template-columns: 1fr auto auto; gap: 16px; align-items: center; background: var(--color-white); border: 1px solid var(--color-border); border-radius: var(--radius-md); padding: 16px; color: inherit; text-decoration: none; }
      .row:hover { border-color: var(--color-brand-primary); }
      .row small { display: block; color: var(--color-ink-muted); }
      .badge { font-size: 0.78rem; padding: 4px 10px; border-radius: 999px; background: var(--color-canvas-subtle); }
      .badge[data-status='PAID'] { background: var(--color-brand-primary); color: var(--color-white); }
      .badge[data-status='CANCELLED'], .badge[data-status='EXPIRED'] { background: var(--color-accent-terracota); color: var(--color-white); }
      .primary-button { background: var(--color-brand-primary); color: var(--color-white); border-radius: var(--radius-sm); padding: 12px 20px; text-decoration: none; display: inline-block; margin-top: 12px; }
      .state-message { text-align: center; padding: 48px 0; color: var(--color-ink-muted); }
    `,
  ],
})
export class OrdersComponent implements OnInit {
  private readonly checkout = inject(CheckoutService);
  readonly formatArs = formatArs;

  readonly orders = signal<Order[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  label = (s: Order['status']): string => ORDER_STATUS_LABEL[s];
  unitCount = (o: Order): number => o.items.reduce((acc, i) => acc + i.quantity, 0);

  ngOnInit(): void {
    this.checkout.listOrders().subscribe({
      next: (orders) => {
        this.orders.set(orders);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('No pudimos cargar tus pedidos.');
      },
    });
  }
}
