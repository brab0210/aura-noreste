import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WishlistLine, WishlistService } from '../../core/wishlist/wishlist.service';
import { apiErrorMessage } from '../../core/api-error';
import { formatArs } from '../../core/money';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="wishlist-page">
      <h1>Favoritos</h1>

      <div *ngIf="isLoading() && wishlist.items().length === 0" class="state-message" role="status">Cargando favoritos…</div>

      <div *ngIf="!isLoading() && wishlist.items().length === 0" class="state-message">
        <p>Todavía no guardaste prendas.</p>
        <a class="primary-button" routerLink="/">Explorar prendas</a>
      </div>

      <ul class="fav-grid" *ngIf="wishlist.items().length > 0">
        <li class="fav-card" *ngFor="let item of wishlist.items()">
          <a [routerLink]="['/producto', item.slug]" class="fav-image" tabindex="-1" aria-hidden="true">
            <img *ngIf="item.imageUrl" [src]="item.imageUrl" [alt]="item.name" />
            <span *ngIf="!item.inStock" class="sold-out-badge">Sin stock</span>
          </a>
          <div class="fav-info">
            <a [routerLink]="['/producto', item.slug]" class="fav-name">{{ item.name }}</a>
            <p class="fav-price">
              <ng-container *ngIf="item.discountPercentage > 0; else regularPrice">
                <s class="price-old">{{ formatArs(item.basePriceArs) }}</s>
                <strong class="price-new">{{ formatArs(item.finalPriceArs) }}</strong>
                <span class="discount-tag">-{{ item.discountPercentage }}%</span>
              </ng-container>
              <ng-template #regularPrice>{{ formatArs(item.basePriceArs) }}</ng-template>
            </p>
            <button type="button" class="link-button" [disabled]="busy()" (click)="remove(item)">
              Quitar de favoritos
            </button>
          </div>
        </li>
      </ul>

      <p *ngIf="error()" class="feedback error" role="alert">{{ error() }}</p>
    </section>
  `,
  styles: [
    `
      .wishlist-page { max-width: 1100px; margin: 0 auto; padding: 32px 16px; }
      h1 { font-family: var(--font-serif); font-size: 2.2rem; margin-bottom: 24px; }
      .fav-grid { list-style: none; display: grid; gap: 24px; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
      .fav-image img { width: 100%; aspect-ratio: 3 / 4; object-fit: cover; border-radius: var(--radius-sm); background: var(--color-canvas-subtle); }
      .fav-image { position: relative; display: block; }
      .sold-out-badge { position: absolute; bottom: 12px; left: 12px; background: var(--color-ink); color: var(--color-white); font-size: 0.75rem; font-weight: 600; padding: 3px 8px; border-radius: var(--radius-sm); }
      .fav-name { font-weight: 600; display: block; margin-top: 8px; }
      .fav-price { color: var(--color-ink-muted); font-size: 0.9rem; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
      .price-old { color: var(--color-ink-faint); }
      .price-new { color: var(--color-ink); font-size: 1rem; }
      .discount-tag { background: var(--color-accent-terracota); color: var(--color-white); font-size: 0.7rem; font-weight: 600; padding: 2px 6px; border-radius: var(--radius-sm); }
      .link-button { background: none; border: 0; color: var(--color-brand-primary); text-decoration: underline; cursor: pointer; padding: 0; font-size: 0.85rem; }
      .primary-button { display: inline-block; background: var(--color-brand-primary); color: var(--color-white); border-radius: var(--radius-sm); padding: 10px 16px; }
      .state-message { text-align: center; padding: 48px 0; color: var(--color-ink-muted); }
      .feedback.error { color: var(--color-accent-terracota); margin-top: 16px; }
    `,
  ],
})
export class WishlistComponent implements OnInit {
  readonly wishlist = inject(WishlistService);
  readonly formatArs = formatArs;
  readonly isLoading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.wishlist.load().subscribe({
      next: () => this.isLoading.set(false),
      error: (err: unknown) => {
        this.isLoading.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos cargar tus favoritos.'));
      },
    });
  }

  remove(item: WishlistLine): void {
    this.busy.set(true);
    this.error.set(null);
    this.wishlist.remove(item.productId).subscribe({
      next: () => this.busy.set(false),
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos quitar el producto.'));
      },
    });
  }
}
