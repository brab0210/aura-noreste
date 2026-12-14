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

interface CategoryImage {
  src: string;
  srcset: string;
  position: string;
}

const HOME_IMG = 'images/home';

/** Fotos de campaña por categoría (stand-ins CC0 hasta tener fotos propias). */
const CATEGORY_IMAGES: Record<string, CategoryImage> = {
  remeras: {
    src: `${HOME_IMG}/photo-f61766864-960.jpg`,
    srcset: `${HOME_IMG}/photo-f61766864-500.jpg 500w, ${HOME_IMG}/photo-f61766864-960.jpg 960w`,
    position: '57% 50%',
  },
  camisas: {
    src: `${HOME_IMG}/photo-f58828791-960.jpg`,
    srcset: `${HOME_IMG}/photo-f58828791-500.jpg 500w, ${HOME_IMG}/photo-f58828791-960.jpg 960w`,
    position: '45% 50%',
  },
  pantalones: {
    src: `${HOME_IMG}/photo-f61844991-960.jpg`,
    srcset: `${HOME_IMG}/photo-f61844991-500.jpg 500w, ${HOME_IMG}/photo-f61844991-960.jpg 960w`,
    position: '72% 50%',
  },
  vestidos: {
    src: `${HOME_IMG}/photo-f61827488-960.jpg`,
    srcset: `${HOME_IMG}/photo-f61827488-500.jpg 500w, ${HOME_IMG}/photo-f61827488-960.jpg 960w`,
    position: '34% 50%',
  },
};

@Component({
  selector: 'app-storefront',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './storefront.component.html',
  styleUrl: './storefront.component.scss',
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
  readonly currencies: readonly Currency[] = ['ARS', 'USD'];
  readonly skeletons = Array.from({ length: 8 }, (_, i) => i);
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

  setCurrency(currency: Currency): void {
    this.currency = currency;
  }

  /** Categorías con foto de campaña para el banner (máximo 4). */
  get featuredCategories(): Category[] {
    return this.categories.filter((c) => CATEGORY_IMAGES[c.slug]).slice(0, 4);
  }

  categoryImage(slug: string): CategoryImage | null {
    return CATEGORY_IMAGES[slug] ?? null;
  }

  /** Desde el banner de categorías: filtra el catálogo y lleva al listado. */
  selectCategory(slug: string): void {
    this.loadProducts(slug);
    document.getElementById('catalogo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
