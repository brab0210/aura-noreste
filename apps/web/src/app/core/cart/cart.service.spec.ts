import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CartService, CartView } from './cart.service';

const API = 'http://localhost:3000/api/v1/cart';

const view: CartView = {
  lines: [
    {
      itemId: 'i1',
      variantId: 'v1',
      productId: 'p1',
      productName: 'Remera Yerba',
      productSlug: 'remera-yerba',
      imageUrl: null,
      size: 'M',
      color: 'Arena',
      quantity: 2,
      unitPrice: '15000.00',
      lineTotal: '30000.00',
      stock: 5,
      stockIssue: false,
    },
    {
      itemId: 'i2',
      variantId: 'v2',
      productId: 'p2',
      productName: 'Camisa Lino',
      productSlug: 'camisa-lino',
      imageUrl: null,
      size: 'L',
      color: 'Carbón',
      quantity: 1,
      unitPrice: '20000.00',
      lineTotal: '20000.00',
      stock: 0,
      stockIssue: true,
    },
  ],
  totals: {
    subtotal: '50000.00',
    discountAmount: '0.00',
    couponCode: null,
    total: '50000.00',
  },
};

describe('CartService', () => {
  let service: CartService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carga la bolsa con cookie de invitado y calcula cantidades y alertas de stock', () => {
    service.load().subscribe();

    const req = http.expectOne(API);
    expect(req.request.method).toBe('GET');
    expect(req.request.withCredentials).toBeTrue();
    req.flush(view);

    expect(service.itemCount()).toBe(3);
    expect(service.hasStockIssue()).toBeTrue();
    expect(service.totals().total).toBe('50000.00');
  });

  it('agregar envía sólo variantId y cantidad; el precio lo decide el servidor', () => {
    service.addItem('v1', 2).subscribe();

    const req = http.expectOne(`${API}/items`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ variantId: 'v1', quantity: 2 });
    expect(req.request.body.priceArs).toBeUndefined();
    req.flush(view);
  });

  it('fusiona el carrito de invitado al iniciar sesión', () => {
    service.mergeAfterLogin().subscribe();

    const req = http.expectOne(`${API}/merge`);
    expect(req.request.method).toBe('POST');
    expect(req.request.withCredentials).toBeTrue();
    req.flush(view);
  });

  it('reset vacía el estado local', () => {
    service.load().subscribe();
    http.expectOne(API).flush(view);

    service.reset();

    expect(service.lines().length).toBe(0);
    expect(service.itemCount()).toBe(0);
  });
});
