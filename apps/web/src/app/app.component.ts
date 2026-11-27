import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CatalogService, Product, Category } from './services/catalog.service';

type Currency = 'ARS' | 'USD';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent implements OnInit {
  readonly title = 'Aura Noreste';
  bnaSellRate = 1625;
  currency: Currency = 'ARS';

  categories: Category[] = [];
  products: Product[] = [];
  selectedCategorySlug: string | null = null;
  searchQuery: string = '';
  isLoading = true;
  error: string | null = null;

  constructor(private readonly catalogService: CatalogService) {}

  ngOnInit(): void {
    this.loadCatalogData();
  }

  loadCatalogData(): void {
    this.isLoading = true;
    this.error = null;

    this.catalogService.getExchangeRate().subscribe({
      next: (rate) => {
        if (rate && rate.sellRate) {
          this.bnaSellRate = parseFloat(rate.sellRate);
        }
      },
      error: () => console.warn('Usando cotización BNA de respaldo.'),
    });

    this.catalogService.getCategories().subscribe({
      next: (cats) => (this.categories = cats),
      error: (err) => console.error('Error cargando categorías', err),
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
      error: (err) => {
        console.error('Error cargando productos', err);
        this.error = 'No se pudo conectar con el catálogo de Aura Noreste.';
        this.isLoading = false;
      },
    });
  }

  get filteredProducts(): Product[] {
    if (!this.searchQuery.trim()) {
      return this.products;
    }
    const q = this.searchQuery.toLowerCase();
    return this.products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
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
