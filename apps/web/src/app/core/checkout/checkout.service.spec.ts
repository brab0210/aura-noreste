import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CheckoutService, formatCountdown, secondsUntil } from './checkout.service';
import { API_BASE } from '../api-base';

describe('CheckoutService', () => {
  let service: CheckoutService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CheckoutService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('createOrder envía la Idempotency-Key y sólo contacto/entrega', () => {
    const body = {
      deliveryMethod: 'PICKUP' as const,
      contactName: 'Ana',
      contactPhone: '+54 3764 123456',
      pickupPointId: 'posadas-centro',
    };
    service.createOrder(body as never, 'key-1').subscribe();
    const req = http.expectOne(`${API_BASE}/checkout`);
    expect(req.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(Object.keys(req.request.body as object)).not.toContain('totalArs');
    req.flush({});
  });

  it('syncPayment consulta al servidor por la orden', () => {
    service.syncPayment('o1').subscribe();
    const req = http.expectOne(`${API_BASE}/orders/o1/payment/sync`);
    expect(req.request.method).toBe('POST');
    req.flush({ orderId: 'o1', orderStatus: 'PAID', paymentStatus: 'APPROVED' });
  });
});

describe('cuenta regresiva de la reserva', () => {
  it('secondsUntil nunca es negativo', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(secondsUntil('2026-01-01T00:09:30Z', now)).toBe(570);
    expect(secondsUntil('2025-12-31T23:59:00Z', now)).toBe(0);
  });

  it('formatCountdown usa mm:ss', () => {
    expect(formatCountdown(570)).toBe('09:30');
    expect(formatCountdown(0)).toBe('00:00');
  });
});
