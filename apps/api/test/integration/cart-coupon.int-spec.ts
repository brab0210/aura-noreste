import { DiscountType } from '../../src/promotions/entities/coupon.entity';
import {
  createCoupon,
  createTestApp,
  createVariant,
  loginAs,
  type TestContext,
} from './helpers';

interface CartBody {
  cart: { items: { id: string; quantity: number; priceSnapshot: string }[] };
  totals: {
    subtotal: string;
    discountAmount: string;
    couponCode: string | null;
    total: string;
  };
}

describe('Carrito y cupones (integración)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  it('un visitante arma su carrito con cookie httpOnly y precio del servidor', async () => {
    const variant = await createVariant(ctx.ds, {
      price: '12500.50',
      stock: 3,
    });
    const agent = ctx.http();

    const res = await agent
      .post('/api/v1/cart/items')
      .send({ variantId: variant.id, quantity: 2 })
      .expect(201);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).find(
      (c) => c.startsWith('cart_token='),
    );
    expect(cookie).toMatch(/HttpOnly/i);

    const body = res.body as CartBody;
    expect(body.cart.items[0].priceSnapshot).toBe('12500.50');
    expect(body.totals).toMatchObject({
      subtotal: '25001.00',
      total: '25001.00',
    });
  });

  it('no acepta precio ni total enviados por el cliente', async () => {
    const variant = await createVariant(ctx.ds);
    await ctx
      .http()
      .post('/api/v1/cart/items')
      .send({ variantId: variant.id, quantity: 1, priceArs: '1.00' })
      .expect(400);
  });

  it('rechaza cantidades por encima del stock y valores fuera de rango', async () => {
    const variant = await createVariant(ctx.ds, { stock: 2 });
    const { auth } = await loginAs(ctx);
    await ctx
      .http()
      .post('/api/v1/cart/items')
      .set(auth)
      .send({ variantId: variant.id, quantity: 3 })
      .expect(400);
    await ctx
      .http()
      .post('/api/v1/cart/items')
      .set(auth)
      .send({ variantId: variant.id, quantity: 0 })
      .expect(400);

    await ctx
      .http()
      .post('/api/v1/cart/items')
      .set(auth)
      .send({ variantId: variant.id, quantity: 2 })
      .expect(201);
    // Sumar una unidad más supera el stock disponible.
    await ctx
      .http()
      .post('/api/v1/cart/items')
      .set(auth)
      .send({ variantId: variant.id, quantity: 1 })
      .expect(400);
  });

  describe('cupones', () => {
    let auth: { Authorization: string };

    beforeAll(async () => {
      ({ auth } = await loginAs(ctx));
      const variant = await createVariant(ctx.ds, {
        price: '9999.99',
        stock: 10,
      });
      await ctx
        .http()
        .post('/api/v1/cart/items')
        .set(auth)
        .send({ variantId: variant.id, quantity: 3 })
        .expect(201);
    });

    it('porcentual: descuento calculado en centavos en el servidor', async () => {
      const coupon = await createCoupon(ctx.ds, {
        discountType: DiscountType.PERCENTAGE,
        discountValue: '15.00',
      });
      const res = await ctx
        .http()
        .post('/api/v1/cart/coupon')
        .set(auth)
        .send({ code: coupon.code.toLowerCase() })
        .expect(200);
      // 3 × 9999.99 = 29999.97; 15 % = 4499.9955 → 4500.00
      expect((res.body as CartBody).totals).toEqual({
        subtotal: '29999.97',
        discountAmount: '4500.00',
        couponCode: coupon.code,
        total: '25499.97',
      });
    });

    it('fijo: nunca deja el total negativo', async () => {
      const coupon = await createCoupon(ctx.ds, {
        discountType: DiscountType.FIXED,
        discountValue: '999999.00',
      });
      const res = await ctx
        .http()
        .post('/api/v1/cart/coupon')
        .set(auth)
        .send({ code: coupon.code })
        .expect(200);
      expect((res.body as CartBody).totals).toMatchObject({
        discountAmount: '29999.97',
        total: '0.00',
      });
    });

    it.each([
      ['inexistente', {}, 404, 'NO-EXISTE'],
      ['inactivo', { isActive: false }, 404, undefined],
      ['vencido', { expiresAt: new Date(Date.now() - 60_000) }, 400, undefined],
      [
        'futuro',
        { startsAt: new Date(Date.now() + 3_600_000) },
        400,
        undefined,
      ],
      ['mínimo no alcanzado', { minOrderAmount: '50000.00' }, 400, undefined],
      ['sin usos globales', { maxUsages: 1, usagesCount: 1 }, 409, undefined],
    ])('rechaza cupón %s', async (_label, overrides, status, code) => {
      const coupon = await createCoupon(ctx.ds, overrides);
      await ctx
        .http()
        .post('/api/v1/cart/coupon')
        .set(auth)
        .send({ code: code ?? coupon.code })
        .expect(status);
    });

    it('quitar el cupón restituye el total', async () => {
      const res = await ctx
        .http()
        .delete('/api/v1/cart/coupon')
        .set(auth)
        .expect(200);
      expect((res.body as CartBody).totals).toMatchObject({
        discountAmount: '0.00',
        couponCode: null,
        total: '29999.97',
      });
    });
  });
});
