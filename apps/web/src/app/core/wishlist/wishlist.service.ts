import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export interface WishlistLine {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  basePriceArs: string;
}

export interface WishlistView {
  items: WishlistLine[];
}

/** Lista de deseos del usuario autenticado. Requiere sesión. */
@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:3000/api/v1/wishlist';

  private readonly _items = signal<WishlistLine[]>([]);
  readonly items = this._items.asReadonly();
  readonly productIds = computed(() => new Set(this._items().map((i) => i.productId)));

  has(productId: string): boolean {
    return this.productIds().has(productId);
  }

  load(): Observable<WishlistView> {
    return this.http
      .get<WishlistView>(this.apiUrl, { withCredentials: true })
      .pipe(tap((view) => this._items.set(view.items)));
  }

  add(productId: string): Observable<WishlistView> {
    return this.http
      .post<WishlistView>(
        `${this.apiUrl}/items`,
        { productId },
        { withCredentials: true },
      )
      .pipe(tap((view) => this._items.set(view.items)));
  }

  remove(productId: string): Observable<WishlistView> {
    return this.http
      .delete<WishlistView>(`${this.apiUrl}/items/${productId}`, {
        withCredentials: true,
      })
      .pipe(tap((view) => this._items.set(view.items)));
  }

  reset(): void {
    this._items.set([]);
  }
}
