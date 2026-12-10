import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE } from '../core/api-base';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  size: string;
  color: string;
  colorCode?: string;
  priceArs: string;
  /** Precio vigente con la mejor promoción, calculado por el servidor. */
  finalPriceArs: string;
  discountPercentage: number;
  stock: number;
}

export interface ProductImage {
  id: string;
  url: string;
  altText?: string;
  order: number;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  basePriceArs: string;
  /** Precio vigente con la mejor promoción; igual a basePriceArs si no hay promo. */
  finalPriceArs: string;
  /** 0 si no hay promoción vigente. */
  discountPercentage: number;
  gender: string;
  isActive: boolean;
  isFeatured: boolean;
  category: Category;
  variants: ProductVariant[];
  images: ProductImage[];
}

export interface ExchangeRate {
  id: string;
  currency: string;
  sellRate: string;
  buyRate?: string;
  source: string;
  fetchedAt: string;
}

@Injectable({
  providedIn: 'root',
})
export class CatalogService {
  private readonly apiUrl = `${API_BASE}/catalog`;

  constructor(private readonly http: HttpClient) {}

  getCategories(): Observable<Category[]> {
    return this.http.get<Category[]>(`${this.apiUrl}/categories`);
  }

  getProducts(categorySlug?: string): Observable<Product[]> {
    const url = categorySlug
      ? `${this.apiUrl}/products?category=${categorySlug}`
      : `${this.apiUrl}/products`;
    return this.http.get<Product[]>(url);
  }

  getProductBySlug(slug: string): Observable<Product> {
    return this.http.get<Product>(`${this.apiUrl}/products/${slug}`);
  }

  getExchangeRate(): Observable<ExchangeRate> {
    return this.http.get<ExchangeRate>(`${this.apiUrl}/exchange-rate`);
  }
}
