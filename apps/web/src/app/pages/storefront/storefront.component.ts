import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CatalogService, Product, Category } from '../../services/catalog.service';
import { WishlistService } from '../../core/wishlist/wishlist.service';
import { AuthService } from '../../core/auth/auth.service';

type Currency = 'ARS' | 'USD';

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
        <article class="product-card" *ngFor="let product of filteredProducts">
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
              [attr.aria-pressed]="wishlist.has(product.id)"
              [attr.aria-label]="wishlist.has(product.id) ? 'Quitar de favoritos' : 'Agregar a favoritos'"
              (click)="toggleFavorite(product)"
            >{{ wishlist.has(product.id) ? '♥' : '♡' }}</button>
            <span *ngIf="product.discountPercentage > 0" class="badge">
              -{{ product.discountPercentage }}%
            </span>
          </div>

          <div class="product-info">
            <p class="product-category">{{ product.category.name || 'Indumentaria' }}</p>
            <h3><a [routerLink]="['/producto', product.slug]">{{ product.name }}</a></h3>

            <div class="variant-chips" *ngIf="product.variants && product.variants.length > 0">
              <span *ngFor="let variant of product.variants.slice(0, 4)" class="size-chip">
                {{ variant.size }}
              </span>
            </div>

            <div class="price-row">
              <strong>{{ displayPrice(product.basePriceArs) }}</strong>
              <small *ngIf="currency === 'USD'">Aprox. BNA</small>
            </div>
          </div>
        </article>
      </div>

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
        background: var(--color-white);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      .product-image { position: relative; aspect-ratio: 4/5; background: var(--color-canvas-subtle); }
      .product-image img { width: 100%; height: 100%; object-fit: cover; }
      .fav-button {
        position: absolute; top: 12px; right: 12px;
        background: rgba(255,255,255,0.85); border: none; border-radius: 50%;
        width: 32px; height: 32px; cursor: pointer;
      }
      .badge {
        position: absolute; top: 12px; left: 12px;
        background: var(--color-accent-terracota); color: var(--color-white);
        font-size: 0.75rem; padding: 3px 8px; border-radius: var(--radius-sm); font-weight: 600;
      }
      .product-info { padding: 16px; display: flex; flex-direction: column; flex-grow: 1; }
      .product-category { font-size: 0.8rem; color: var(--color-ink-muted); text-transform: uppercase; }
      .product-info h3 { font-size: 1rem; margin: 4px 0 12px 0; font-weight: 500; }
      .variant-chips { display: flex; gap: 6px; margin-bottom: 12px; }
      .size-chip { font-size: 0.75rem; background: var(--color-canvas-subtle); padding: 2px 6px; border-radius: 2px; }
      .price-row { margin-top: auto; display: flex; justify-content: space-between; align-items: baseline; }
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
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  constructor(private readonly catalogService: CatalogService) {}

  toggleFavorite(product: Product): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login']);
      return;
    }
    const request = this.wishlist.has(product.id)
      ? this.wishlist.remove(product.id)
      : this.wishlist.add(product.id);
    request.subscribe();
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
