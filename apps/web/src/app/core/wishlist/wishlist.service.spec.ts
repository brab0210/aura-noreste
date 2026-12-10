import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WishlistLine, WishlistService } from './wishlist.service';
import { API_BASE } from '../api-base';

const API = `${API_BASE}/wishlist`;
const line = (productId: string): WishlistLine => ({
  productId,
  name: 'Remera',
  slug: 'remera',
  imageUrl: null,
  basePriceArs: '10000.00',
  finalPriceArs: '10000.00',
  discountPercentage: 0,
  inStock: true,
});

describe('WishlistService', () => {
  let service: WishlistService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(WishlistService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('toggle muestra el favorito al instante y confirma con el servidor', () => {
    service.toggle('p1')!.subscribe();
    expect(service.has('p1')).toBeTrue();
    expect(service.isPending('p1')).toBeTrue();

    http.expectOne(`${API}/items`).flush({ items: [line('p1')] });
    expect(service.has('p1')).toBeTrue();
    expect(service.isPending('p1')).toBeFalse();
  });

  it('ignora clics repetidos mientras la operación está en curso', () => {
    service.toggle('p1')!.subscribe();
    expect(service.toggle('p1')).toBeNull();
    http.expectOne(`${API}/items`).flush({ items: [line('p1')] });
  });

  it('si el servidor falla, vuelve al estado real', () => {
    service.toggle('p1')!.subscribe({ error: () => undefined });
    expect(service.has('p1')).toBeTrue();
    http.expectOne(`${API}/items`).flush(null, { status: 500, statusText: 'Error' });
    expect(service.has('p1')).toBeFalse();
  });

  it('quitar un favorito existente usa DELETE', () => {
    service.load().subscribe();
    http.expectOne(API).flush({ items: [line('p1')] });

    service.toggle('p1')!.subscribe();
    expect(service.has('p1')).toBeFalse();
    const req = http.expectOne(`${API}/items/p1`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ items: [] });
    expect(service.items()).toEqual([]);
  });
});
