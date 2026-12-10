import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, finalize, tap } from 'rxjs';
import { API_BASE } from '../api-base';

export interface WishlistLine {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  basePriceArs: string;
  finalPriceArs: string;
  discountPercentage: number;
  inStock: boolean;
}

export interface WishlistView {
  items: WishlistLine[];
}

/** Lista de deseos del usuario autenticado. Requiere sesión. */
@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_BASE}/wishlist`;

  private readonly _items = signal<WishlistLine[]>([]);
  readonly items = this._items.asReadonly();
  readonly productIds = computed(() => new Set(this._items().map((i) => i.productId)));

  /** IDs con una operación en curso. Mientras exista, el estado mostrado es el optimista. */
  private readonly _pending = signal<ReadonlySet<string>>(new Set());

  /** Estado mostrado: el del servidor, invertido si hay un cambio pendiente. */
  has(productId: string): boolean {
    const serverState = this.productIds().has(productId);
    return this._pending().has(productId) ? !serverState : serverState;
  }

  isPending(productId: string): boolean {
    return this._pending().has(productId);
  }

  /**
   * Alterna favorito con respuesta inmediata en la UI. Si el servidor falla,
   * el estado vuelve al del servidor al finalizar la petición. Ignora clics
   * repetidos mientras la operación del mismo producto está en curso.
   */
  toggle(productId: string): Observable<WishlistView> | null {
    if (this.isPending(productId)) return null;
    const wasFavorite = this.productIds().has(productId);
    this.setPending(productId, true);
    const request = wasFavorite ? this.remove(productId) : this.add(productId);
    return request.pipe(finalize(() => this.setPending(productId, false)));
  }

  private setPending(productId: string, on: boolean): void {
    const next = new Set(this._pending());
    if (on) next.add(productId);
    else next.delete(productId);
    this._pending.set(next);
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
