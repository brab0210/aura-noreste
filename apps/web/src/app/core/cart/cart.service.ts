import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_BASE } from '../api-base';

export interface CartLine {
  itemId: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  imageUrl: string | null;
  size: string;
  color: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
  stock: number;
  stockIssue: boolean;
}

export interface CartTotals {
  subtotal: string;
  discountAmount: string;
  couponCode: string | null;
  total: string;
}

export interface CartView {
  lines: CartLine[];
  totals: CartTotals;
}

const EMPTY_VIEW: CartView = {
  lines: [],
  totals: { subtotal: '0.00', discountAmount: '0.00', couponCode: null, total: '0.00' },
};

/**
 * Estado del carrito. El servidor calcula todos los totales; el frontend
 * sólo los muestra. Guest y usuario se identifican por cookie / token.
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${API_BASE}/cart`;

  private readonly _view = signal<CartView>(EMPTY_VIEW);
  readonly view = this._view.asReadonly();
  readonly lines = computed(() => this._view().lines);
  readonly totals = computed(() => this._view().totals);
  readonly itemCount = computed(() =>
    this.lines().reduce((acc, line) => acc + line.quantity, 0),
  );
  readonly hasStockIssue = computed(() => this.lines().some((l) => l.stockIssue));

  load(): Observable<CartView> {
    return this.http
      .get<CartView>(this.apiUrl, { withCredentials: true })
      .pipe(tap((view) => this._view.set(view)));
  }

  addItem(variantId: string, quantity: number): Observable<CartView> {
    return this.http
      .post<CartView>(
        `${this.apiUrl}/items`,
        { variantId, quantity },
        { withCredentials: true },
      )
      .pipe(tap((view) => this._view.set(view)));
  }

  updateItem(itemId: string, quantity: number): Observable<CartView> {
    return this.http
      .patch<CartView>(
        `${this.apiUrl}/items/${itemId}`,
        { quantity },
        { withCredentials: true },
      )
      .pipe(tap((view) => this._view.set(view)));
  }

  removeItem(itemId: string): Observable<CartView> {
    return this.http
      .delete<CartView>(`${this.apiUrl}/items/${itemId}`, { withCredentials: true })
      .pipe(tap((view) => this._view.set(view)));
  }

  applyCoupon(code: string): Observable<CartView> {
    return this.http
      .post<CartView>(`${this.apiUrl}/coupon`, { code }, { withCredentials: true })
      .pipe(tap((view) => this._view.set(view)));
  }

  removeCoupon(): Observable<CartView> {
    return this.http
      .delete<CartView>(`${this.apiUrl}/coupon`, { withCredentials: true })
      .pipe(tap((view) => this._view.set(view)));
  }

  /** Fusiona el carrito de invitado con el del usuario recién autenticado. */
  mergeAfterLogin(): Observable<CartView> {
    return this.http
      .post<CartView>(`${this.apiUrl}/merge`, {}, { withCredentials: true })
      .pipe(tap((view) => this._view.set(view)));
  }

  reset(): void {
    this._view.set(EMPTY_VIEW);
  }
}
