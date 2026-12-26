import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE } from '../api-base';

export type OrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'CANCELLED' | 'EXPIRED';
export type DeliveryMethod = 'DELIVERY' | 'PICKUP';
export type ShipmentStatus = 'PENDING' | 'READY_FOR_PICKUP' | 'IN_TRANSIT' | 'DELIVERED';
export type PaymentStatus =
  | 'PENDING'
  | 'IN_PROCESS'
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'CHARGED_BACK';

export interface PurchaseQuota {
  limit: number | null;
  used: number;
  remaining: number | null;
}

export interface PickupPoint {
  id: string;
  name: string;
  address: string;
  city: string;
  hours: string;
}

export interface DeliveryQuote {
  zone: string;
  costArs: string;
  freeShipping: boolean;
  estimatedDays: { min: number; max: number };
  estimatedDeliveryAt: string;
  remainingForFreeShippingArs: string;
}

export interface CheckoutAddress {
  street: string;
  number: string;
  apartment?: string;
  city: string;
  province: string;
  postalCode: string;
}

export interface CheckoutRequest {
  deliveryMethod: DeliveryMethod;
  contactName: string;
  contactPhone: string;
  contactEmail?: string;
  address?: CheckoutAddress;
  pickupPointId?: string;
}

export interface OrderItem {
  id: string;
  variantId: string;
  productName: string;
  size: string;
  color: string;
  imageUrl: string | null;
  quantity: number;
  unitPriceArs: string;
  lineTotalArs: string;
}

export interface Shipment {
  method: DeliveryMethod;
  costArs: string;
  estimatedDeliveryAt: string | null;
  trackingCode: string | null;
  status: ShipmentStatus;
}

export interface Order {
  id: string;
  status: OrderStatus;
  deliveryMethod: DeliveryMethod;
  subtotalArs: string;
  discountArs: string;
  shippingArs: string;
  totalArs: string;
  couponCode: string | null;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  shippingAddress: (CheckoutAddress & { apartment: string | null }) | null;
  pickupPointId: string | null;
  expiresAt: string;
  paidAt: string | null;
  createdAt: string;
  items: OrderItem[];
  shipment: Shipment | null;
}

export interface PreferenceView {
  paymentId: string;
  preferenceId: string;
  checkoutUrl: string;
  sandboxCheckoutUrl: string | null;
}

export interface PaymentSync {
  orderId: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus | null;
}

/** Llamadas del flujo de compra. Totales, stock y estados los decide siempre el servidor. */
@Injectable({ providedIn: 'root' })
export class CheckoutService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_BASE;

  quota(): Observable<PurchaseQuota> {
    return this.http.get<PurchaseQuota>(`${this.apiUrl}/checkout/quota`);
  }

  pickupPoints(): Observable<PickupPoint[]> {
    return this.http.get<PickupPoint[]>(`${this.apiUrl}/pickup-points`);
  }

  quote(postalCode: string): Observable<DeliveryQuote> {
    return this.http.post<DeliveryQuote>(`${this.apiUrl}/shipping/quotes`, { postalCode });
  }

  /** Con la misma `idempotencyKey`, reintentar devuelve la misma orden. */
  createOrder(body: CheckoutRequest, idempotencyKey: string): Observable<Order> {
    return this.http.post<Order>(`${this.apiUrl}/checkout`, body, {
      headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }),
    });
  }

  createPreference(orderId: string): Observable<PreferenceView> {
    return this.http.post<PreferenceView>(`${this.apiUrl}/payments/preferences`, { orderId });
  }

  /** Confirma el pago consultando al proveedor; no confía en la URL de retorno. */
  syncPayment(orderId: string): Observable<PaymentSync> {
    return this.http.post<PaymentSync>(`${this.apiUrl}/orders/${orderId}/payment/sync`, {});
  }

  getOrder(orderId: string): Observable<Order> {
    return this.http.get<Order>(`${this.apiUrl}/orders/${orderId}`);
  }

  listOrders(): Observable<Order[]> {
    return this.http.get<Order[]>(`${this.apiUrl}/orders`);
  }

  cancelOrder(orderId: string): Observable<Order> {
    return this.http.post<Order>(`${this.apiUrl}/orders/${orderId}/cancel`, {});
  }
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Pendiente de pago',
  PAID: 'Pagado',
  CANCELLED: 'Cancelado',
  EXPIRED: 'Reserva vencida',
};

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  PENDING: 'Preparando el pedido',
  READY_FOR_PICKUP: 'Listo para retirar',
  IN_TRANSIT: 'En camino',
  DELIVERED: 'Entregado',
};

/** Segundos que faltan hasta `iso` (mínimo 0). */
export function secondsUntil(iso: string, now: number = Date.now()): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
}

/** `mm:ss` para la cuenta regresiva de la reserva. */
export function formatCountdown(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
