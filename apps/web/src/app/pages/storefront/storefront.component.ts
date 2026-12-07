import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CatalogService, Product, ProductVariant, Category } from '../../services/catalog.service';
import { WishlistService } from '../../core/wishlist/wishlist.service';
import { AuthService } from '../../core/auth/auth.service';
import { CartService } from '../../core/cart/cart.service';
import { apiErrorMessage } from '../../core/api-error';

type Currency = 'ARS' | 'USD';

const PAGE_SIZE_OPTIONS = [10, 20, 30] as const;

@Component({
  selector: 'app-storefront',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section id="inicio" class="hero">
      <div class="hero-copy">
        <p class="eyebrow">Otoño · invierno 2026</p>
        <h1>Vestir el ritmo de cada día.</h1>
        <p class="intro">
          Prendas simples, versátiles y hechas para acompañarte con el aire del litoral.
        </p>
        <a class="primary-button" href="#catalogo">Explorar prendas</a>
      </div>
      <div class="hero-image" aria-label="Espacio para campaña editorial de Aura Noreste">
        <span>Nueva temporada</span>
      </div>
    </section>

    <section id="catalogo" class="products-section">
      <div class="catalog-toolbar">
        <div class="category-pills">
          <button
            type="button"
            class="pill-btn"
            [class.active]="selectedCategorySlug === null"
            (click)="loadProducts()">
            Todos
          </button>
          <button
            *ngFor="let cat of categories"
            type="button"
            class="pill-btn"
            [class.active]="selectedCategorySlug === cat.slug"
            (click)="loadProducts(cat.slug)">
            {{ cat.name }}
          </button>
        </div>

        <div class="toolbar-right">
          <input
            type="text"
            class="search-input"
            placeholder="Buscar prenda..."
            [(ngModel)]="searchQuery"
            (ngModelChange)="page = 1"
            aria-label="Buscar en el catálogo"
          />
          <button
            type="button"
            class="currency-btn"
            (click)="toggleCurrency()"
            [attr.aria-label]="'Cambiar moneda. Actual: ' + currency">
            {{ currency }} <span *ngIf="currency === 'USD'">≈</span>
          </button>
        </div>
      </div>

      <div class="section-heading">
        <div>
          <p class="eyebrow">Catálogo completo en vivo</p>
          <h2>
            {{ selectedCategorySlug ? (selectedCategorySlug | titlecase) : 'Toda la colección' }}
            ({{ filteredProducts.length }})
          </h2>
        </div>
        <span *ngIf="currency === 'USD'" class="bna-notice">
          Cotización BNA venta: \${{ bnaSellRate }}
        </span>
      </div>

      <div *ngIf="isLoading" class="state-message">
        <p>Cargando catálogo de Aura Noreste...</p>
      </div>

      <div *ngIf="error && !isLoading" class="state-message error">
        <p>{{ error }}</p>
        <button type="button" class="primary-button" (click)="loadCatalogData()">Reintentar</button>
      </div>

      <div *ngIf="!isLoading && !error" class="product-grid">
        <article class="product-card" *ngFor="let product of pagedProducts">
          <div class="product-image">
            <img
              *ngIf="product.images && product.images.length > 0"
              [src]="product.images[0].url"
              [alt]="product.images[0].altText || product.name"
              loading="lazy"
            />
            <button
              type="button"
              class="fav-button"
              [class.active]="wishlist.has(product.id)"
              [class.pending]="wishlist.isPending(product.id)"
              [attr.aria-pressed]="wishlist.has(product.id)"
              [attr.aria-label]="wishlist.has(product.id) ? 'Quitar de favoritos' : 'Agregar a favoritos'"
              (click)="toggleFavorite(product)"
            >
              <span class="heart" aria-hidden="true">{{ wishlist.has(product.id) ? '♥' : '♡' }}</span>
            </button>
            <span *ngIf="product.discountPercentage > 0" class="badge">
              -{{ product.discountPercentage }}%
            </span>
            <span *ngIf="availableVariants(product).length === 0" class="sold-out-badge">Sin stock</span>
          </div>

          <div class="product-info">
            <p class="product-category">{{ product.category.name || 'Indumentaria' }}</p>
            <h3><a class="card-link" [routerLink]="['/producto', product.slug]">{{ product.name }}</a></h3>

            <div class="variant-chips" *ngIf="product.variants && product.variants.length > 0">
              <span *ngFor="let variant of product.variants.slice(0, 4)" class="size-chip">
                {{ variant.size }}
              </span>
            </div>

            <div class="price-row">
              <ng-container *ngIf="product.discountPercentage > 0; else regularPrice">
                <s class="price-old">{{ displayPrice(product.basePriceArs) }}</s>
                <strong class="price-new">{{ displayPrice(product.finalPriceArs) }}</strong>
              </ng-container>
              <ng-template #regularPrice>
                <strong>{{ displayPrice(product.basePriceArs) }}</strong>
              </ng-template>
              <small *ngIf="currency === 'USD'">Aprox. BNA</small>
            </div>

            <div class="card-actions">
              <button
                type="button"
                class="bag-button"
                [attr.aria-expanded]="pickerProductId === product.id"
                [attr.aria-label]="'Agregar ' + product.name + ' a la bolsa'"
                [disabled]="availableVariants(product).length === 0"
                (click)="togglePicker(product)"
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
                  <path d="M5 8h14l-1 12H6L5 8z" />
                  <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                </svg>
              </button>
              <span *ngIf="availableVariants(product).length === 0" class="out-of-stock">Sin stock</span>
            </div>

            <ul
              *ngIf="pickerProductId === product.id"
              class="variant-picker"
              aria-label="Elegí talle y color"
            >
              <li *ngFor="let variant of availableVariants(product)">
                <button
                  type="button"
                  class="variant-option"
                  [disabled]="addingVariantId !== null"
                  (click)="addVariant(product, variant)"
                >
                  {{ variant.size }}<ng-container *ngIf="variant.color"> · {{ variant.color }}</ng-container>
                </button>
              </li>
            </ul>

            <p
              *ngIf="cardFeedback && cardFeedback.productId === product.id"
              class="card-feedback"
              [class.error]="cardFeedback.isError"
              role="status"
            >{{ cardFeedback.text }}</p>
          </div>
        </article>
      </div>

      <nav
        *ngIf="!isLoading && !error && filteredProducts.length > 0"
        class="pager"
        aria-label="Paginación del catálogo"
      >
        <div class="page-size" role="group" aria-label="Productos por página">
          <span>Mostrar</span>
          <button
            *ngFor="let size of pageSizeOptions"
            type="button"
            class="pill-btn"
            [class.active]="pageSize === size"
            [attr.aria-pressed]="pageSize === size"
            (click)="setPageSize(size)"
          >{{ size }}</button>
        </div>
        <div class="page-links">
          <button type="button" class="pill-btn" [disabled]="page === 1" (click)="goToPage(page - 1)">
            Anterior
          </button>
          <button
            *ngFor="let n of pageNumbers"
            type="button"
            class="pill-btn"
            [class.active]="n === page"
            [attr.aria-current]="n === page ? 'page' : null"
            [attr.aria-label]="'Página ' + n"
            (click)="goToPage(n)"
          >{{ n }}</button>
          <button type="button" class="pill-btn" [disabled]="page === totalPages" (click)="goToPage(page + 1)">
            Siguiente
          </button>
        </div>
      </nav>

      <div *ngIf="!isLoading && !error && filteredProducts.length === 0" class="state-message">
        <p>No se encontraron prendas que coincidan con la búsqueda.</p>
      </div>
    </section>

    <section class="promise">
      <div>
        <span>01</span>
        <h2>Hasta 5 talles</h2>
        <p>Variantes claras y stock real por prenda.</p>
      </div>
      <div>
        <span>02</span>
        <h2>Envío o retiro</h2>
        <p>Opciones de entrega y seguimiento transparente.</p>
      </div>
      <div>
        <span>03</span>
        <h2>Precios claros</h2>
        <p>Cobro en ARS, referencia informativa BNA en USD.</p>
      </div>
    </section>
  `,
  styles: [
    `
      .hero {
        display: grid;
        grid-template-columns: 1.2fr 1fr;
        align-items: center;
        padding: 48px 32px;
        background: var(--color-canvas-subtle);
        border-bottom: 1px solid var(--color-border);
      }
      .hero-copy { padding-right: 32px; }
      .eyebrow {
        text-transform: uppercase;
        font-size: 0.8rem;
        letter-spacing: 0.1em;
        color: var(--color-brand-primary);
        margin-bottom: 8px;
      }
      .hero-copy h1 {
        font-family: var(--font-serif);
        font-size: 3rem;
        line-height: 1.15;
        color: var(--color-ink);
        margin-bottom: 16px;
      }
      .intro {
        font-size: 1.1rem;
        color: var(--color-ink-muted);
        margin-bottom: 24px;
        max-width: 480px;
      }
      .primary-button {
        display: inline-block;
        background: var(--color-brand-primary);
        color: var(--color-white);
        padding: 12px 28px;
        border-radius: var(--radius-sm);
        font-weight: 500;
        border: none;
        cursor: pointer;
      }
      .primary-button:hover { background: var(--color-brand-hover); }
      .hero-image {
        height: 300px;
        background: var(--color-sand);
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-md);
        color: var(--color-ink);
        font-family: var(--font-serif);
        font-size: 1.5rem;
      }
      .products-section { padding: 36px 32px; }
      .catalog-toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 16px;
        margin-bottom: 24px;
      }
      .category-pills { display: flex; flex-wrap: wrap; gap: 8px; }
      .pill-btn {
        background: none;
        border: 1px solid var(--color-border);
        padding: 6px 14px;
        border-radius: var(--radius-sm);
        cursor: pointer;
        color: var(--color-ink-muted);
        font-family: var(--font-sans);
      }
      .pill-btn.active {
        background: var(--color-brand-primary);
        border-color: var(--color-brand-primary);
        color: var(--color-white);
      }
      .toolbar-right { display: flex; gap: 10px; align-items: center; }
      .search-input {
        border: 1px solid var(--color-border);
        border-radius: var(--radius-sm);
        padding: 7px 12px;
        font-size: 0.9rem;
        background: var(--color-white);
      }
      .currency-btn {
        background: var(--color-white);
        border: 1px solid var(--color-border);
        padding: 7px 12px;
        border-radius: var(--radius-sm);
        cursor: pointer;
      }
      .section-heading {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        margin-bottom: 24px;
      }
      .section-heading h2 { font-family: var(--font-serif); font-size: 2rem; }
      .bna-notice { font-size: 0.85rem; color: var(--color-ink-muted); }
      .state-message { text-align: center; padding: 48px 0; color: var(--color-ink-muted); }
      .state-message.error { color: var(--color-accent-terracota); }
      .product-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 24px;
      }
      .product-card {
        position: relative;
        background: var(--color-white);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        transition: box-shadow 0.2s ease, transform 0.2s ease;
      }
      .product-card:hover { box-shadow: var(--shadow-md); transform: translateY(-2px); }
      .product-image { position: relative; aspect-ratio: 4/5; background: var(--color-canvas-subtle); }
      .product-image img { width: 100%; height: 100%; object-fit: cover; }
      /* Toda la tarjeta navega al producto: el enlace del nombre cubre la tarjeta. */
      .card-link::after { content: ''; position: absolute; inset: 0; }
      .card-link:focus-visible { outline: none; }
      .product-card:has(.card-link:focus-visible) { outline: 2px solid var(--color-brand-primary); outline-offset: 2px; }
      .fav-button {
        position: absolute; top: 12px; right: 12px; z-index: 2;
        display: grid; place-items: center;
        background: rgba(255,255,255,0.9); border: none; border-radius: 50%;
        width: 36px; height: 36px; cursor: pointer;
        box-shadow: var(--shadow-sm);
        transition: background-color 0.2s ease, transform 0.15s ease;
      }
      .fav-button .heart {
        font-size: 1.2rem; line-height: 1;
        color: var(--color-ink-muted);
        transition: color 0.2s ease, transform 0.2s ease;
      }
      .fav-button:hover { background: var(--color-white); transform: scale(1.08); }
      .fav-button:hover .heart { color: var(--color-accent-terracota); }
      .fav-button:focus-visible { outline: 2px solid var(--color-brand-primary); outline-offset: 2px; }
      .fav-button.active .heart { color: var(--color-accent-terracota); }
      .fav-button.active { animation: heart-pop 0.35s ease-out; }
      .fav-button.pending { cursor: progress; }
      @keyframes heart-pop {
        0% { transform: scale(1); }
        40% { transform: scale(1.3); }
        100% { transform: scale(1); }
      }
      @media (prefers-reduced-motion: reduce) {
        .fav-button.active, .product-card, .fav-button, .fav-button .heart { animation: none; transition: none; }
        .product-card:hover { transform: none; }
      }
      .badge {
        position: absolute; top: 12px; left: 12px;
        background: var(--color-accent-terracota); color: var(--color-white);
        font-size: 0.75rem; padding: 3px 8px; border-radius: var(--radius-sm); font-weight: 600;
      }
      .sold-out-badge {
        position: absolute; bottom: 12px; left: 12px;
        background: var(--color-ink); color: var(--color-white);
        font-size: 0.75rem; padding: 3px 8px; border-radius: var(--radius-sm); font-weight: 600;
      }
      .product-info { padding: 16px; display: flex; flex-direction: column; flex-grow: 1; }
      .product-category { font-size: 0.8rem; color: var(--color-ink-muted); text-transform: uppercase; }
      .product-info h3 { font-size: 1rem; margin: 4px 0 12px 0; font-weight: 500; }
      .variant-chips { display: flex; gap: 6px; margin-bottom: 12px; }
      .size-chip { font-size: 0.75rem; background: var(--color-canvas-subtle); padding: 2px 6px; border-radius: 2px; }
      .price-row { margin-top: auto; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
      .price-old { color: var(--color-ink-faint); font-size: 0.9rem; }
      .price-new { color: var(--color-ink); font-size: 1.05rem; }
      .price-row small { color: var(--color-ink-muted); margin-left: auto; }
      .card-actions {
        position: relative; z-index: 2;
        display: flex; align-items: center; gap: 8px; margin-top: 12px;
      }
      .bag-button {
        display: grid; place-items: center;
        width: 40px; height: 40px;
        background: var(--color-brand-primary); color: var(--color-white);
        border: none; border-radius: var(--radius-sm); cursor: pointer;
        transition: background-color 0.2s ease, transform 0.15s ease;
      }
      .bag-button:hover:not(:disabled) { background: var(--color-brand-hover); transform: translateY(-1px); }
      .bag-button[aria-expanded='true'] { background: var(--color-ink); }
      .bag-button:focus-visible { outline: 2px solid var(--color-ink); outline-offset: 2px; }
      .bag-button:disabled { background: var(--color-sand); color: var(--color-ink-faint); cursor: not-allowed; }
      .out-of-stock { font-size: 0.8rem; color: var(--color-ink-faint); }
      .variant-picker {
        position: relative; z-index: 2;
        list-style: none; margin: 10px 0 0; padding: 0;
        display: flex; flex-wrap: wrap; gap: 6px;
      }
      .variant-option {
        font-size: 0.8rem; padding: 6px 10px;
        background: var(--color-white); color: var(--color-ink);
        border: 1px solid var(--color-border); border-radius: var(--radius-sm); cursor: pointer;
        transition: border-color 0.2s ease, background-color 0.2s ease;
      }
      .variant-option:hover:not(:disabled) { border-color: var(--color-brand-primary); background: var(--color-canvas-subtle); }
      .variant-option:focus-visible { outline: 2px solid var(--color-brand-primary); outline-offset: 2px; }
      .variant-option:disabled { opacity: 0.6; cursor: progress; }
      .card-feedback { position: relative; z-index: 2; margin: 8px 0 0; font-size: 0.8rem; color: var(--color-brand-primary); }
      .card-feedback.error { color: var(--color-accent-terracota); }
      .pager {
        display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
        gap: 16px; margin-top: 40px;
      }
      .page-size, .page-links { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .page-size span { font-size: 0.9rem; color: var(--color-ink-muted); margin-right: 4px; }
      .pill-btn:hover:not(:disabled):not(.active) { border-color: var(--color-brand-primary); }
      .pill-btn:focus-visible { outline: 2px solid var(--color-brand-primary); outline-offset: 2px; }
      .pill-btn:disabled { opacity: 0.45; cursor: not-allowed; }
      .pill-btn.active { min-width: 0; }
      .promise {
        display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px;
        padding: 48px 32px; background: var(--color-canvas-subtle); border-top: 1px solid var(--color-border);
      }
      .promise span { font-family: var(--font-serif); font-size: 1.5rem; color: var(--color-brand-primary); display: block; margin-bottom: 8px; }
      @media (max-width: 768px) {
        .hero, .promise { grid-template-columns: 1fr; }
        .hero-image { display: none; }
      }
    `,
  ],
})
export class StorefrontComponent implements OnInit {
  bnaSellRate = 1625;
  currency: Currency = 'ARS';
  categories: Category[] = [];
  products: Product[] = [];
  selectedCategorySlug: string | null = null;
  searchQuery = '';
  isLoading = true;
  error: string | null = null;

  readonly wishlist = inject(WishlistService);
  readonly cart = inject(CartService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly pageSizeOptions = PAGE_SIZE_OPTIONS;
  pageSize: number = PAGE_SIZE_OPTIONS[0];
  page = 1;
  pickerProductId: string | null = null;
  addingVariantId: string | null = null;
  cardFeedback: { productId: string; text: string; isError: boolean } | null = null;

  constructor(private readonly catalogService: CatalogService) {}

  toggleFavorite(product: Product): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.wishlist.toggle(product.id)?.subscribe({
      error: (err: unknown) =>
        this.showCardFeedback(product.id, apiErrorMessage(err, 'No pudimos actualizar favoritos.'), true),
    });
  }

  /** Variantes con stock. Un talle sin stock no se ofrece en la tarjeta. */
  availableVariants(product: Product): ProductVariant[] {
    return (product.variants ?? []).filter((v) => v.stock > 0);
  }

  togglePicker(product: Product): void {
    this.pickerProductId = this.pickerProductId === product.id ? null : product.id;
    this.cardFeedback = null;
  }

  addVariant(product: Product, variant: ProductVariant): void {
    if (this.addingVariantId !== null) return;
    this.addingVariantId = variant.id;
    this.cart.addItem(variant.id, 1).subscribe({
      next: () => {
        this.addingVariantId = null;
        this.pickerProductId = null;
        this.showCardFeedback(product.id, `Agregaste ${product.name} (${variant.size}) a la bolsa.`, false);
      },
      error: (err: unknown) => {
        this.addingVariantId = null;
        this.showCardFeedback(product.id, apiErrorMessage(err, 'No pudimos agregar el producto.'), true);
      },
    });
  }

  private showCardFeedback(productId: string, text: string, isError: boolean): void {
    this.cardFeedback = { productId, text, isError };
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.filteredProducts.length / this.pageSize));
  }

  get pageNumbers(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get pagedProducts(): Product[] {
    const start = (this.page - 1) * this.pageSize;
    return this.filteredProducts.slice(start, start + this.pageSize);
  }

  setPageSize(size: number): void {
    this.pageSize = size;
    this.page = 1;
  }

  goToPage(n: number): void {
    if (n < 1 || n > this.totalPages || n === this.page) return;
    this.page = n;
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  ngOnInit(): void {
    this.loadCatalogData();
  }

  loadCatalogData(): void {
    this.isLoading = true;
    this.error = null;

    this.catalogService.getExchangeRate().subscribe({
      next: (rate) => {
        if (rate?.sellRate) this.bnaSellRate = parseFloat(rate.sellRate);
      },
      error: () => {},
    });

    this.catalogService.getCategories().subscribe({
      next: (cats) => (this.categories = cats),
      error: () => {},
    });

    this.loadProducts();
  }

  loadProducts(categorySlug?: string): void {
    this.isLoading = true;
    this.page = 1;
    this.pickerProductId = null;
    this.selectedCategorySlug = categorySlug || null;

    this.catalogService.getProducts(this.selectedCategorySlug || undefined).subscribe({
      next: (prods) => {
        this.products = prods;
        this.isLoading = false;
      },
      error: () => {
        this.error = 'No se pudo conectar con el catálogo de Aura Noreste.';
        this.isLoading = false;
      },
    });
  }

  get filteredProducts(): Product[] {
    if (!this.searchQuery.trim()) return this.products;
    const q = this.searchQuery.toLowerCase();
    return this.products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q),
    );
  }

  toggleCurrency(): void {
    this.currency = this.currency === 'ARS' ? 'USD' : 'ARS';
  }

  displayPrice(priceArs: string | number): string {
    const numPrice = typeof priceArs === 'string' ? parseFloat(priceArs) : priceArs;
    if (this.currency === 'ARS') {
      return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        maximumFractionDigits: 0,
      }).format(numPrice);
    }

    return `${new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 1,
    }).format(numPrice / this.bnaSellRate)} aprox.`;
  }
}
