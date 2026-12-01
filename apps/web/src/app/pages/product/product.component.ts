import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CatalogService, Product, ProductVariant } from '../../services/catalog.service';
import { CartService } from '../../core/cart/cart.service';
import { WishlistService } from '../../core/wishlist/wishlist.service';
import { AuthService } from '../../core/auth/auth.service';
import { apiErrorMessage } from '../../core/api-error';
import { formatArs } from '../../core/money';

const MAX_QTY_PER_ADD = 10;

@Component({
  selector: 'app-product',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <section class="product-page" *ngIf="product() as p; else loadingOrError">
      <nav class="crumbs" aria-label="Migas de pan">
        <a routerLink="/">Catálogo</a> / <span>{{ p.name }}</span>
      </nav>

      <div class="product-layout">
        <div class="gallery">
          <img *ngIf="p.images?.length" [src]="p.images[0].url" [alt]="p.images[0].altText || p.name" />
        </div>

        <div class="details">
          <p class="category">{{ p.category.name || 'Indumentaria' }}</p>
          <h1>{{ p.name }}</h1>
          <p class="price">{{ formatArs(p.basePriceArs) }}</p>
          <p class="description">{{ p.description }}</p>

          <fieldset class="variants">
            <legend>Talle y color</legend>
            <div class="variant-options">
              <button
                type="button"
                *ngFor="let v of p.variants"
                class="variant-option"
                [class.selected]="selected()?.id === v.id"
                [disabled]="v.stock <= 0"
                [attr.aria-pressed]="selected()?.id === v.id"
                (click)="select(v)"
              >
                {{ v.size }} · {{ v.color }}
                <span *ngIf="v.stock <= 0" class="out">Sin stock</span>
              </button>
            </div>
          </fieldset>

          <div class="buy-row">
            <label class="qty">
              Cantidad
              <select [value]="quantity()" (change)="quantity.set(+$any($event.target).value)" [disabled]="!selected()">
                <option *ngFor="let n of quantityOptions()" [value]="n">{{ n }}</option>
              </select>
            </label>

            <button type="button" class="primary-button" [disabled]="!selected() || busy()" (click)="addToCart(p)">
              {{ busy() ? 'Agregando…' : 'Agregar a la bolsa' }}
            </button>

            <button
              type="button"
              class="fav"
              [class.active]="wishlist.has(p.id)"
              [attr.aria-pressed]="wishlist.has(p.id)"
              (click)="toggleFavorite(p)"
            >
              {{ wishlist.has(p.id) ? '♥ En favoritos' : '♡ Favoritos' }}
            </button>
          </div>

          <p *ngIf="selected() && selected()!.stock <= 3" class="low-stock">
            Quedan {{ selected()!.stock }} unidades.
          </p>
          <p *ngIf="feedback()" class="feedback ok" role="status">{{ feedback() }}</p>
          <p *ngIf="error()" class="feedback error" role="alert">{{ error() }}</p>
        </div>
      </div>
    </section>

    <ng-template #loadingOrError>
      <div class="state-message" role="status" *ngIf="!error(); else notFound">Cargando prenda…</div>
      <ng-template #notFound>
        <div class="state-message">
          <p>No encontramos esa prenda.</p>
          <a routerLink="/">Volver al catálogo</a>
        </div>
      </ng-template>
    </ng-template>
  `,
  styles: [
    `
      .product-page { max-width: 1100px; margin: 0 auto; padding: 24px 16px 48px; }
      .crumbs { font-size: 0.85rem; color: var(--color-ink-muted); margin-bottom: 24px; }
      .product-layout { display: grid; gap: 32px; grid-template-columns: 1fr; }
      @media (min-width: 900px) { .product-layout { grid-template-columns: 1fr 1fr; } }
      .gallery img { width: 100%; aspect-ratio: 3 / 4; object-fit: cover; border-radius: var(--radius-md); background: var(--color-canvas-subtle); }
      .category { color: var(--color-ink-muted); font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; }
      h1 { font-family: var(--font-serif); font-size: 2.2rem; margin: 4px 0 8px; }
      .price { font-size: 1.3rem; font-weight: 600; }
      .description { margin: 16px 0 24px; color: var(--color-ink-muted); }
      .variants { border: 0; margin-bottom: 24px; }
      .variants legend { font-weight: 600; margin-bottom: 8px; }
      .variant-options { display: flex; flex-wrap: wrap; gap: 8px; }
      .variant-option { border: 1px solid var(--color-border); background: var(--color-white); padding: 8px 12px; border-radius: var(--radius-sm); cursor: pointer; }
      .variant-option.selected { border-color: var(--color-brand-primary); box-shadow: inset 0 0 0 1px var(--color-brand-primary); }
      .variant-option:disabled { opacity: 0.45; cursor: not-allowed; text-decoration: line-through; }
      .out { display: block; font-size: 0.7rem; text-decoration: none; }
      .buy-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
      .qty { display: grid; gap: 4px; font-size: 0.85rem; }
      select { padding: 8px; border: 1px solid var(--color-border); border-radius: var(--radius-sm); }
      .primary-button { background: var(--color-brand-primary); color: var(--color-white); border: 0; border-radius: var(--radius-sm); padding: 12px 20px; cursor: pointer; }
      .primary-button:disabled { opacity: 0.5; cursor: not-allowed; }
      .fav { background: none; border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 12px 16px; cursor: pointer; }
      .fav.active { color: var(--color-accent-terracota); border-color: var(--color-accent-terracota); }
      .low-stock { color: var(--color-accent-terracota); font-size: 0.9rem; margin-top: 12px; }
      .feedback { margin-top: 12px; }
      .feedback.ok { color: var(--color-brand-primary); }
      .feedback.error { color: var(--color-accent-terracota); }
      .state-message { text-align: center; padding: 64px 0; color: var(--color-ink-muted); }
    `,
  ],
})
export class ProductComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly auth = inject(AuthService);
  readonly cart = inject(CartService);
  readonly wishlist = inject(WishlistService);
  readonly formatArs = formatArs;

  readonly product = signal<Product | null>(null);
  readonly selected = signal<ProductVariant | null>(null);
  readonly quantity = signal(1);
  readonly busy = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly quantityOptions = computed(() => {
    const stock = this.selected()?.stock ?? 0;
    const max = Math.min(stock, MAX_QTY_PER_ADD);
    return Array.from({ length: Math.max(max, 1) }, (_, i) => i + 1);
  });

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.catalog.getProductBySlug(slug).subscribe({
      next: (product) => {
        this.product.set(product);
        const first = product.variants.find((v) => v.stock > 0) ?? null;
        this.selected.set(first);
      },
      error: () => this.error.set('not-found'),
    });
  }

  select(variant: ProductVariant): void {
    this.selected.set(variant);
    this.quantity.set(1);
    this.feedback.set(null);
    this.error.set(null);
  }

  addToCart(product: Product): void {
    const variant = this.selected();
    if (!variant) return;
    this.busy.set(true);
    this.feedback.set(null);
    this.error.set(null);
    this.cart.addItem(variant.id, this.quantity()).subscribe({
      next: () => {
        this.busy.set(false);
        this.feedback.set(`Agregaste ${product.name} (${variant.size}) a la bolsa.`);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(err, 'No pudimos agregar el producto.'));
      },
    });
  }

  toggleFavorite(product: Product): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login']);
      return;
    }
    const request = this.wishlist.has(product.id)
      ? this.wishlist.remove(product.id)
      : this.wishlist.add(product.id);
    request.subscribe({
      error: (err: unknown) =>
        this.error.set(apiErrorMessage(err, 'No pudimos actualizar favoritos.')),
    });
  }
}
