import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';

export interface AdminVariant {
  id: string;
  sku: string;
  size: string;
  color: string;
  colorCode: string | null;
  priceArs: string | null;
  stock: number;
}

export interface AdminImage {
  id: string;
  url: string;
  altText: string | null;
  order: number;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  basePriceArs: string;
  gender: string;
  categoryId: string;
  brandId: string | null;
  isActive: boolean;
  isFeatured: boolean;
  archivedAt: string | null;
  category?: { name: string };
  variants: AdminVariant[];
  images: AdminImage[];
}

export interface ProductPage {
  items: AdminProduct[];
  total: number;
  page: number;
  limit: number;
}

/** Registro genérico de los listados simples (categorías, cupones, etc.). */
export type Row = { id: string } & Record<string, unknown>;

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly base = `${inject(AuthService).apiBase}/admin`;

  list(resource: string): Observable<Row[]> {
    return this.http.get<Row[]>(`${this.base}/${resource}`);
  }

  create<T = Row>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${this.base}/${path}`, body);
  }

  update<T = Row>(path: string, id: string, body: unknown): Observable<T> {
    return this.http.patch<T>(`${this.base}/${path}/${id}`, body);
  }

  remove(path: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${path}/${id}`);
  }

  products(filters: Record<string, string | number>): Observable<ProductPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '') params = params.set(key, value);
    }
    return this.http.get<ProductPage>(`${this.base}/products`, { params });
  }

  product(id: string): Observable<AdminProduct> {
    return this.http.get<AdminProduct>(`${this.base}/products/${id}`);
  }
}
