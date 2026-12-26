import type { Page, Route } from '@playwright/test';

/**
 * API falsa en memoria para los E2E. Reproduce los contratos de `apps/api` que
 * usa la web (catálogo, auth, carrito, favoritos, checkout y pago) para probar la
 * interfaz de punta a punta sin base de datos ni Mercado Pago. La lógica de
 * negocio real (stock, cupones, totales) está cubierta por los tests de
 * integración de la API.
 */
const API = 'http://localhost:3000/api/v1';
export const WEB = 'http://localhost:4200';

const money = (cents: number) => (cents / 100).toFixed(2);
const cents = (value: string) => Math.round(Number(value) * 100);

export const PASSWORD = 'Sup3rSecreta!';

interface Variant {
  id: string;
  sku: string;
  size: string;
  color: string;
  colorCode: string;
  priceArs: string;
  finalPriceArs: string;
  discountPercentage: number;
  stock: number;
}

function product(n: number, name: string, price: string, stock: number) {
  const id = `p${n}`;
  const variants: Variant[] = [
    { id: `v${n}m`, sku: `SKU-${n}-M`, size: 'M', color: 'Arena', colorCode: '#DCCFBF', priceArs: price, finalPriceArs: price, discountPercentage: 0, stock },
    { id: `v${n}l`, sku: `SKU-${n}-L`, size: 'L', color: 'Arena', colorCode: '#DCCFBF', priceArs: price, finalPriceArs: price, discountPercentage: 0, stock: 0 },
  ];
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    description: `${name} de fibras naturales.`,
    basePriceArs: price,
    finalPriceArs: price,
    discountPercentage: 0,
    gender: 'UNISEX',
    isActive: true,
    isFeatured: n === 1,
    category: { id: 'c1', name: 'Remeras', slug: 'remeras' },
    variants,
    images: [],
  };
}

type Product = ReturnType<typeof product>;

export class MockApi {
  readonly products: Product[] = [
    product(1, 'Remera Yerba', '30000.00', 3),
    product(2, 'Camisa Lino', '45000.00', 5),
    product(3, 'Pantalón Monte', '52000.00', 2),
  ];
  readonly user = {
    id: 'u1',
    email: 'ana@test.dev',
    firstName: 'Ana',
    lastName: 'Pérez',
    avatarUrl: null,
    phone: '+54 3764 123456',
    role: 'CUSTOMER',
    isEmailVerified: true,
    isPhoneVerified: false,
    needsOnboarding: false,
    oauthProviders: [],
    addresses: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  loggedIn = false;
  cart: { itemId: string; variantId: string; quantity: number }[] = [];
  coupon: string | null = null;
  purchasesLeft = 2;
  wishlist = new Set<string>();
  orders: Record<string, unknown>[] = [];
  /** Peticiones recibidas, para afirmar contratos (p. ej. que no se envía el total). */
  readonly calls: { method: string; path: string; body: unknown; headers: Record<string, string> }[] = [];

  async install(page: Page): Promise<void> {
    await page.route(`${API}/**`, (route) => this.handle(route));
  }

  login(): void {
    this.loggedIn = true;
  }

  // ─── Router ────────────────────────────────────────────────────────────────

  private async handle(route: Route): Promise<void> {
    const req = route.request();
    const cors = {
      'Access-Control-Allow-Origin': WEB,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Idempotency-Key, X-Retry-Auth',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    };
    if (req.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }

    const url = new URL(req.url());
    const path = url.pathname.replace('/api/v1', '');
    const body = req.postDataJSON?.() ?? null;
    this.calls.push({ method: req.method(), path, body, headers: req.headers() });

    const [status, json] = this.dispatch(req.method(), path, url, body, req.headers());
    await route.fulfill({
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
      body: json === undefined ? '' : JSON.stringify(json),
    });
  }

  private requireAuth(headers: Record<string, string>): boolean {
    return this.loggedIn && headers['authorization'] === 'Bearer e2e-token';
  }

  private dispatch(
    method: string,
    path: string,
    url: URL,
    body: Record<string, unknown> | null,
    headers: Record<string, string>,
  ): [number, unknown] {
    const unauthorized: [number, unknown] = [401, { message: 'Unauthorized' }];
    const key = `${method} ${path}`;

    // Catálogo
    if (key === 'GET /catalog/categories') return [200, [{ id: 'c1', name: 'Remeras', slug: 'remeras' }]];
    if (key === 'GET /catalog/products') return [200, this.products];
    if (key === 'GET /catalog/exchange-rate') {
      return [200, { id: 'r1', currency: 'USD', sellRate: '1500.00', source: 'BNA', fetchedAt: new Date().toISOString() }];
    }
    if (method === 'GET' && path.startsWith('/catalog/products/')) {
      const found = this.products.find((p) => p.slug === path.split('/').pop());
      return found ? [200, found] : [404, { message: 'Producto no encontrado' }];
    }

    // Auth
    if (key === 'POST /auth/login') {
      if (body?.['email'] !== this.user.email || body?.['password'] !== PASSWORD) {
        return [401, { message: 'Credenciales inválidas.' }];
      }
      this.loggedIn = true;
      return [200, this.auth()];
    }
    if (key === 'POST /auth/refresh') return this.loggedIn ? [200, this.auth()] : unauthorized;
    if (key === 'POST /auth/logout') {
      this.loggedIn = false;
      return [204, undefined];
    }
    if (key === 'POST /auth/register') {
      return [201, { message: 'Cuenta creada. Revisá tu correo electrónico.', devVerificationToken: 'tok' }];
    }
    if (key === 'GET /users/me' || key === 'GET /auth/me') {
      return this.requireAuth(headers) ? [200, this.user] : unauthorized;
    }

    // Carrito (invitado o usuario: el mock comparte un único carrito)
    if (key === 'GET /cart' || key === 'POST /cart/merge') return [200, this.cartView()];
    if (key === 'POST /cart/items') {
      const variant = this.variant(String(body?.['variantId']));
      const qty = Number(body?.['quantity']);
      const line = this.cart.find((l) => l.variantId === variant?.id);
      if (!variant || (line?.quantity ?? 0) + qty > variant.stock) {
        return [400, { message: `Stock insuficiente. Disponible: ${variant?.stock ?? 0}` }];
      }
      if (line) line.quantity += qty;
      else this.cart.push({ itemId: `i-${variant.id}`, variantId: variant.id, quantity: qty });
      return [201, this.cartView()];
    }
    if (method === 'PATCH' && path.startsWith('/cart/items/')) {
      const line = this.cart.find((l) => l.itemId === path.split('/').pop());
      if (line) line.quantity = Number(body?.['quantity']);
      return [200, this.cartView()];
    }
    if (method === 'DELETE' && path.startsWith('/cart/items/')) {
      this.cart = this.cart.filter((l) => l.itemId !== path.split('/').pop());
      return [200, this.cartView()];
    }
    if (key === 'POST /cart/coupon') {
      const code = String(body?.['code'] ?? '').toUpperCase();
      if (code !== 'AURA10') return [404, { message: 'Cupón no encontrado o inactivo' }];
      this.coupon = code;
      return [200, this.cartView()];
    }
    if (key === 'DELETE /cart/coupon') {
      this.coupon = null;
      return [200, this.cartView()];
    }

    // Favoritos
    if (path.startsWith('/wishlist')) {
      if (!this.requireAuth(headers)) return unauthorized;
      if (method === 'POST') this.wishlist.add(String(body?.['productId']));
      if (method === 'DELETE') this.wishlist.delete(path.split('/').pop()!);
      return [method === 'POST' ? 201 : 200, this.wishlistView()];
    }

    // Checkout y pago
    if (key === 'GET /pickup-points') {
      return [200, [{ id: 'posadas-centro', name: 'Posadas Centro', address: 'Bolívar 1550', city: 'Posadas', hours: 'Lun a Vie 9 a 19' }]];
    }
    if (key === 'GET /checkout/quota') {
      if (!this.requireAuth(headers)) return unauthorized;
      return [200, { limit: 2, used: 2 - this.purchasesLeft, remaining: this.purchasesLeft }];
    }
    if (key === 'POST /checkout') {
      if (!this.requireAuth(headers)) return unauthorized;
      const order = this.createOrder(body ?? {});
      return [201, order];
    }
    if (key === 'POST /payments/preferences') {
      const orderId = String(body?.['orderId']);
      // "Mercado Pago" devuelve al comprador directo a la página de resultado.
      return [201, {
        paymentId: 'pay-1',
        preferenceId: 'pref-1',
        checkoutUrl: `${WEB}/checkout/resultado?orderId=${orderId}&result=success`,
        sandboxCheckoutUrl: null,
      }];
    }
    const sync = /^\/orders\/([^/]+)\/payment\/sync$/.exec(path);
    if (method === 'POST' && sync) {
      const order = this.orders.find((o) => o['id'] === sync[1]);
      if (!order) return [404, { message: 'Orden no encontrada' }];
      order['status'] = 'PAID';
      order['paidAt'] = new Date().toISOString();
      this.cart = [];
      this.coupon = null;
      return [200, { orderId: order['id'], orderStatus: 'PAID', paymentStatus: 'APPROVED' }];
    }
    if (key === 'GET /orders') return this.requireAuth(headers) ? [200, this.orders] : unauthorized;
    if (method === 'GET' && path.startsWith('/orders/')) {
      const order = this.orders.find((o) => o['id'] === path.split('/').pop());
      return order ? [200, order] : [404, { message: 'Orden no encontrada' }];
    }

    return [404, { message: `Mock sin ruta para ${key}` }];
  }

  // ─── Vistas ────────────────────────────────────────────────────────────────

  private auth() {
    return { accessToken: 'e2e-token', user: this.user };
  }

  private variant(id: string) {
    for (const p of this.products) {
      const v = p.variants.find((x) => x.id === id);
      if (v) return v;
    }
    return undefined;
  }

  private productOf(variantId: string): Product {
    return this.products.find((p) => p.variants.some((v) => v.id === variantId))!;
  }

  cartView() {
    const lines = this.cart.map((l) => {
      const v = this.variant(l.variantId)!;
      const p = this.productOf(l.variantId);
      return {
        itemId: l.itemId,
        variantId: v.id,
        productId: p.id,
        productName: p.name,
        productSlug: p.slug,
        imageUrl: null,
        size: v.size,
        color: v.color,
        quantity: l.quantity,
        unitPrice: v.finalPriceArs,
        lineTotal: money(cents(v.finalPriceArs) * l.quantity),
        stock: v.stock,
        stockIssue: l.quantity > v.stock,
      };
    });
    const subtotal = lines.reduce((acc, l) => acc + cents(l.lineTotal), 0);
    const discount = this.coupon ? Math.round(subtotal / 10) : 0;
    return {
      lines,
      totals: {
        subtotal: money(subtotal),
        discountAmount: money(discount),
        couponCode: this.coupon,
        total: money(subtotal - discount),
      },
    };
  }

  private wishlistView() {
    return {
      items: this.products
        .filter((p) => this.wishlist.has(p.id))
        .map((p) => ({
          productId: p.id,
          name: p.name,
          slug: p.slug,
          imageUrl: null,
          basePriceArs: p.basePriceArs,
          finalPriceArs: p.finalPriceArs,
          discountPercentage: 0,
          inStock: true,
        })),
    };
  }

  private createOrder(body: Record<string, unknown>) {
    const view = this.cartView();
    const order = {
      id: `0000000${this.orders.length + 1}-0000-4000-8000-000000000000`,
      status: 'PENDING_PAYMENT',
      deliveryMethod: body['deliveryMethod'],
      subtotalArs: view.totals.subtotal,
      discountArs: view.totals.discountAmount,
      shippingArs: '0.00',
      totalArs: view.totals.total,
      couponCode: view.totals.couponCode,
      contactName: body['contactName'],
      contactPhone: body['contactPhone'],
      contactEmail: body['contactEmail'] ?? this.user.email,
      shippingAddress: null,
      pickupPointId: body['pickupPointId'] ?? null,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      paidAt: null,
      createdAt: new Date().toISOString(),
      items: view.lines.map((l) => ({
        id: `oi-${l.variantId}`,
        variantId: l.variantId,
        productName: l.productName,
        size: l.size,
        color: l.color,
        imageUrl: null,
        quantity: l.quantity,
        unitPriceArs: l.unitPrice,
        lineTotalArs: l.lineTotal,
      })),
      shipment: { method: body['deliveryMethod'], costArs: '0.00', estimatedDeliveryAt: null, trackingCode: null, status: 'PENDING' },
    };
    this.orders.unshift(order);
    return order;
  }
}
