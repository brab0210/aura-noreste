import { ProductVariant } from '../../src/catalog/entities/product-variant.entity';
import { InventoryReservation } from '../../src/orders/entities/inventory-reservation.entity';
import { Order } from '../../src/orders/entities/order.entity';
import { OrderStatus, ReservationStatus } from '../../src/orders/order.enums';
import { Payment } from '../../src/payments/entities/payment.entity';
import { CouponUsage } from '../../src/promotions/entities/coupon-usage.entity';
import { Coupon } from '../../src/promotions/entities/coupon.entity';
import {
  approvedPayment,
  createCoupon,
  createTestApp,
  createVariant,
  loginAs,
  sendWebhook,
  type TestContext,
} from './helpers';

const PICKUP = {
  deliveryMethod: 'PICKUP',
  contactName: 'Ana Pérez',
  contactPhone: '+54 3764 123456',
  pickupPointId: 'posadas-centro',
};

interface OrderBody {
  id: string;
  status: OrderStatus;
  totalArs: string;
  subtotalArs: string;
  discountArs: string;
}

describe('Checkout, stock y webhook (integración)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  async function buyer(variantId: string, quantity: number) {
    const session = await loginAs(ctx);
    await ctx
      .http()
      .post('/api/v1/cart/items')
      .set(session.auth)
      .send({ variantId, quantity })
      .expect(201);
    return session;
  }

  const stockOf = async (id: string) =>
    (await ctx.ds.getRepository(ProductVariant).findOneByOrFail({ id })).stock;

  it('exige sesión para comprar', async () => {
    await ctx.http().post('/api/v1/checkout').send(PICKUP).expect(401);
  });

  it('crea la orden con totales del servidor, reserva stock y es idempotente', async () => {
    const variant = await createVariant(ctx.ds, {
      price: '20000.00',
      stock: 5,
    });
    const { auth } = await buyer(variant.id, 2);

    const first = await ctx
      .http()
      .post('/api/v1/checkout')
      .set(auth)
      .set('Idempotency-Key', 'compra-1')
      .send({ ...PICKUP, totalArs: '1.00' })
      .expect(400); // campos extra (total del cliente) se rechazan
    expect(first.body).toBeDefined();

    const res = await ctx
      .http()
      .post('/api/v1/checkout')
      .set(auth)
      .set('Idempotency-Key', 'compra-1')
      .send(PICKUP)
      .expect(201);
    const order = res.body as OrderBody;
    expect(order).toMatchObject({
      status: OrderStatus.PENDING_PAYMENT,
      subtotalArs: '40000.00',
      totalArs: '40000.00',
    });

    const again = await ctx
      .http()
      .post('/api/v1/checkout')
      .set(auth)
      .set('Idempotency-Key', 'compra-1')
      .send(PICKUP)
      .expect(201);
    expect((again.body as OrderBody).id).toBe(order.id);

    const reservations = await ctx.ds
      .getRepository(InventoryReservation)
      .find({ where: { orderId: order.id } });
    expect(reservations).toHaveLength(1);
    expect(reservations[0]).toMatchObject({
      quantity: 2,
      status: ReservationStatus.ACTIVE,
    });
    // La reserva no descuenta stock hasta el pago.
    expect(await stockOf(variant.id)).toBe(5);
  });

  it('el stock reservado por otra orden no se puede volver a vender', async () => {
    const variant = await createVariant(ctx.ds, { stock: 3 });
    const a = await buyer(variant.id, 2);
    const b = await buyer(variant.id, 2);

    await ctx
      .http()
      .post('/api/v1/checkout')
      .set(a.auth)
      .send(PICKUP)
      .expect(201);
    const res = await ctx
      .http()
      .post('/api/v1/checkout')
      .set(b.auth)
      .send(PICKUP)
      .expect(409);
    expect(res.body).toMatchObject({
      message: 'Stock insuficiente',
      items: [expect.objectContaining({ requested: 2, available: 1 })],
    });
  });

  it('checkouts concurrentes por la última unidad: sólo uno reserva', async () => {
    const variant = await createVariant(ctx.ds, { stock: 1 });
    const buyers = await Promise.all([
      buyer(variant.id, 1),
      buyer(variant.id, 1),
      buyer(variant.id, 1),
    ]);
    const results = await Promise.all(
      buyers.map((b) =>
        ctx.http().post('/api/v1/checkout').set(b.auth).send(PICKUP),
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409, 409]);
  });

  describe('webhook de Mercado Pago', () => {
    let variant: ProductVariant;
    let order: OrderBody;
    let auth: { Authorization: string };
    let couponCode: string;

    beforeAll(async () => {
      variant = await createVariant(ctx.ds, { price: '10000.00', stock: 4 });
      ({ auth } = await buyer(variant.id, 3));
      couponCode = (await createCoupon(ctx.ds, { maxUsagesPerUser: 1 })).code;
      await ctx
        .http()
        .post('/api/v1/cart/coupon')
        .set(auth)
        .send({ code: couponCode })
        .expect(200);
      const res = await ctx
        .http()
        .post('/api/v1/checkout')
        .set(auth)
        .send(PICKUP)
        .expect(201);
      order = res.body as OrderBody;
      expect(order).toMatchObject({
        subtotalArs: '30000.00',
        discountArs: '3000.00',
        totalArs: '27000.00',
      });
    });

    it('rechaza firmas inválidas sin consultar al proveedor', async () => {
      await sendWebhook(ctx, '111', 'req-bad', 'ts=1,v1=deadbeef').expect(401);
      await ctx
        .http()
        .post('/api/v1/payments/webhook?data.id=111')
        .send({ type: 'payment', data: { id: '111' } })
        .expect(401);
      expect(ctx.mp.getPayment).not.toHaveBeenCalled();
    });

    it('un pago con monto distinto no confirma la orden y marca devolución', async () => {
      const wrong = approvedPayment(order.id, 1);
      ctx.mp.getPayment.mockResolvedValueOnce(wrong);
      await sendWebhook(ctx, String(wrong.id)).expect(200);

      const saved = await ctx.ds
        .getRepository(Order)
        .findOneByOrFail({ id: order.id });
      expect(saved.status).toBe(OrderStatus.PENDING_PAYMENT);
      const payment = await ctx.ds
        .getRepository(Payment)
        .findOneByOrFail({ providerPaymentId: String(wrong.id) });
      expect(payment).toMatchObject({
        requiresRefund: true,
        statusDetail: 'AMOUNT_MISMATCH',
      });
      expect(await stockOf(variant.id)).toBe(4);
    });

    it('pago aprobado: confirma, descuenta stock y registra el cupón una sola vez aunque se repita', async () => {
      const paid = approvedPayment(order.id, 27000);
      ctx.mp.getPayment.mockResolvedValue(paid);

      await sendWebhook(ctx, String(paid.id), 'req-ok').expect(200);
      // Reintento idéntico del proveedor y otra notificación del mismo pago.
      await sendWebhook(ctx, String(paid.id), 'req-ok').expect(200);
      await sendWebhook(ctx, String(paid.id), 'req-otro').expect(200);
      ctx.mp.getPayment.mockReset();

      const saved = await ctx.ds
        .getRepository(Order)
        .findOneByOrFail({ id: order.id });
      expect(saved.status).toBe(OrderStatus.PAID);
      expect(await stockOf(variant.id)).toBe(1);

      const reservation = await ctx.ds
        .getRepository(InventoryReservation)
        .findOneByOrFail({ orderId: order.id });
      expect(reservation.status).toBe(ReservationStatus.CONSUMED);

      const coupon = await ctx.ds
        .getRepository(Coupon)
        .findOneByOrFail({ code: couponCode });
      expect(coupon.usagesCount).toBe(1);
      expect(
        await ctx.ds
          .getRepository(CouponUsage)
          .count({ where: { couponId: coupon.id } }),
      ).toBe(1);

      // Lo comprado sale del carrito.
      const cart = await ctx.http().get('/api/v1/cart').set(auth).expect(200);
      expect(
        (cart.body as { cart: { items: unknown[] } }).cart.items,
      ).toHaveLength(0);
    });

    it('el cupón con tope por usuario ya no se puede reutilizar', async () => {
      await ctx
        .http()
        .post('/api/v1/cart/items')
        .set(auth)
        .send({ variantId: variant.id, quantity: 1 })
        .expect(201);
      await ctx
        .http()
        .post('/api/v1/cart/coupon')
        .set(auth)
        .send({ code: couponCode })
        .expect(409);
    });

    it('si el proveedor falla, responde 5xx para que Mercado Pago reintente', async () => {
      ctx.mp.getPayment.mockRejectedValueOnce(new Error('MP caído'));
      await sendWebhook(ctx, '999', 'req-falla').expect(500);
    });
  });

  it('un usuario no puede ver ni cancelar órdenes ajenas', async () => {
    const variant = await createVariant(ctx.ds, { stock: 2 });
    const owner = await buyer(variant.id, 1);
    const res = await ctx
      .http()
      .post('/api/v1/checkout')
      .set(owner.auth)
      .send(PICKUP)
      .expect(201);
    const orderId = (res.body as OrderBody).id;

    const other = await loginAs(ctx);
    await ctx
      .http()
      .get(`/api/v1/orders/${orderId}`)
      .set(other.auth)
      .expect(404);
    await ctx
      .http()
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set(other.auth)
      .expect(404);

    await ctx
      .http()
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set(owner.auth)
      .expect(200);
    const reservation = await ctx.ds
      .getRepository(InventoryReservation)
      .findOneByOrFail({ orderId });
    expect(reservation.status).toBe(ReservationStatus.RELEASED);
  });
});
