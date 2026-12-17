import {Component, OnInit, computed, inject, signal} from '@angular/core';
import {CommonModule} from '@angular/common';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {CatalogService, Product, ProductVariant} from '../../services/catalog.service';
import {CartService} from '../../core/cart/cart.service';
import {WishlistService} from '../../core/wishlist/wishlist.service';
import {AuthService} from '../../core/auth/auth.service';
import {apiErrorMessage} from '../../core/api-error';
import {formatArs} from '../../core/money';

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
          <img *ngIf="p.images.length" [src]="p.images[0].url" [alt]="p.images[0].altText || p.name" />
        </div>

        <div class="details">
          <p class="category">{{ p.category.name || 'Indumentaria' }}</p>
          <h1>{{ p.name }}</h1>
          <p class="price">
            <ng-container *ngIf="p.discountPercentage > 0; else regularPrice">
              <s class="price-old">{{ formatArs(p.basePriceArs) }}</s>
              <span class="price-new">{{ formatArs(p.finalPriceArs) }}</span>
              <span class="discount-tag">-{{ p.discountPercentage }}%</span>
            </ng-container>
            <ng-template #regularPrice>{{ formatArs(p.basePriceArs) }}</ng-template>
          </p>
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
                [attr.title]="v.stock <= 0 ? 'Sin stock' : null"
                [attr.aria-pressed]="selected()?.id === v.id"
                (click)="select(v)"
              >
                {{ v.size }} · {{ v.color }}
                <span *ngIf="v.stock <= 0" class="out">Sin stock</span>
              </button>
            </div>
          </fieldset>

          <div class="buy-row">
            <div class="qty">
              <span id="qty-label">Cantidad</span>
              <div class="stepper" role="group" aria-labelledby="qty-label">
                <button
                  type="button"
                  [disabled]="quantityOptions().length === 0 || quantity() <= 1"
                  aria-label="Disminuir cantidad"
                  (click)="stepQuantity(-1)"
                >−</button>
                <span class="stepper-value" aria-live="polite">{{ quantityOptions().length ? quantity() : '–' }}</span>
                <button
                  type="button"
                  [disabled]="quantityOptions().length === 0 || quantity() >= maxQuantity()"
                  aria-label="Aumentar cantidad"
                  (click)="stepQuantity(1)"
                >+</button>
              </div>
            </div>

            <button type="button" class="primary-button" [disabled]="quantityOptions().length === 0 || busy()" (click)="addToCart(p)">
              {{ busy() ? 'Agregando…' : soldOut(p) ? 'Sin stock' : 'Agregar a la bolsa' }}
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

          <p *ngIf="selected() && selected()!.stock > 0 && quantityOptions().length === 0" class="low-stock">
            Ya tenés todas las unidades disponibles en la bolsa.
          </p>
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
      .price { font-size: 1.3rem; font-weight: 600; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
      .price-old { color: var(--color-ink-faint); font-size: 1rem; font-weight: 400; }
      .discount-tag { background: var(--color-accent-terracota); color: var(--color-white); font-size: 0.75rem; font-weight: 600; padding: 3px 8px; border-radius: var(--radius-sm); }
      .description { margin: 16px 0 24px; color: var(--color-ink-muted); }
      .variants { border: 0; margin-bottom: 24px; }
      .variants legend { font-weight: 600; margin-bottom: 8px; }
      .variant-options { display: flex; flex-wrap: wrap; gap: 8px; }
      .variant-option { border: 1px solid var(--color-border); background: var(--color-white); padding: 8px 12px; border-radius: var(--radius-sm); cursor: pointer; }
      .variant-option.selected { border-color: var(--color-brand-primary); box-shadow: inset 0 0 0 1px var(--color-brand-primary); }
      .variant-option:disabled { opacity: 0.45; cursor: not-allowed; text-decoration: line-through; }
      .out { display: block; font-size: 0.7rem; text-decoration: none; }
      .buy-row { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; }
      .qty { display: grid; gap: 6px; font-size: 0.85rem; color: var(--color-ink-muted); }
      .stepper { display: inline-flex; align-items: center; justify-self: start; border: 1px solid var(--color-border); border-radius: var(--radius-pill); height: 48px; background: var(--color-white); }
      .stepper button { width: 44px; height: 44px; border: 0; background: none; color: var(--color-brand-primary); font-size: 1.2rem; border-radius: var(--radius-pill); cursor: pointer; }
      .stepper button:hover:not(:disabled) { background: var(--color-canvas-subtle); }
      .stepper button:disabled { color: var(--color-ink-faint); cursor: not-allowed; }
      .stepper button:focus-visible { outline: 2px solid var(--color-brand-primary); outline-offset: 2px; }
      .stepper-value { min-width: 36px; text-align: center; font-weight: 600; color: var(--color-ink); font-variant-numeric: tabular-nums; }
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

  soldOut(product: { variants: { stock: number }[] }): boolean {
    return product.variants.every((v) => v.stock <= 0);
  }

  /** Unidades que todavía se pueden agregar: stock menos lo que ya está en la bolsa. */
  readonly availableForSelected = computed(() => {
    const variant = this.selected();
    if (!variant) return 0;
    const inCart = this.cart.lines().find(l => l.variantId === variant.id)?.quantity ?? 0;
    return Math.max(0, variant.stock - inCart);
  });

  readonly maxQuantity = computed(() => this.quantityOptions().at(-1) ?? 1);

  stepQuantity(delta: number): void {
    const next = Math.min(Math.max(this.quantity() + delta, 1), this.maxQuantity());
    this.quantity.set(next);
  }

  readonly quantityOptions = computed(() => {
    const max = Math.min(this.availableForSelected(), MAX_QTY_PER_ADD);
    return Array.from({length: max}, (_, i) => i + 1);
  });

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug') ?? '';
    this.catalog.getProductBySlug(slug).subscribe({
      next: product => {
        this.product.set(product);
        const first = product.variants.find(v => v.stock > 0) ?? null;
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
    const qty = Math.min(this.quantity(), this.availableForSelected());
    if (!variant || qty < 1) return;
    this.busy.set(true);
    this.feedback.set(null);
    this.error.set(null);
    this.cart.addItem(variant.id, qty).subscribe({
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
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.wishlist.toggle(product.id)?.subscribe({error: (err: unknown) => this.error.set(apiErrorMessage(err, 'No pudimos actualizar favoritos.'))});
  }
}
