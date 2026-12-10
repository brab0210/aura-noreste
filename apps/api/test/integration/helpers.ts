import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcrypt';
import { createHmac, randomUUID } from 'crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { Category } from '../../src/catalog/entities/category.entity';
import { Product } from '../../src/catalog/entities/product.entity';
import { ProductVariant } from '../../src/catalog/entities/product-variant.entity';
import {
  Coupon,
  DiscountType,
} from '../../src/promotions/entities/coupon.entity';
import { User, UserRole } from '../../src/users/entities/user.entity';
import {
  MercadoPagoClient,
  type MercadoPagoPayment,
} from '../../src/payments/mercadopago.client';

export const PASSWORD = 'Sup3rSecreta!';

/** Mercado Pago falso: los tests deciden qué devuelve el proveedor. */
export function fakeMercadoPago() {
  return {
    createPreference: jest.fn((input: { orderId: string }) =>
      Promise.resolve({
        id: `pref-${input.orderId.slice(0, 8)}`,
        init_point: 'https://mp.test/checkout',
        sandbox_init_point: 'https://sandbox.mp.test/checkout',
      }),
    ),
    getPayment: jest.fn<Promise<MercadoPagoPayment>, [string]>(),
    findPaymentsByReference: jest.fn<Promise<MercadoPagoPayment[]>, [string]>(
      () => Promise.resolve([]),
    ),
  };
}

export interface TestContext {
  app: NestExpressApplication;
  ds: DataSource;
  mp: ReturnType<typeof fakeMercadoPago>;
  http: () => ReturnType<typeof request>;
}

/** Levanta la API completa con la misma configuración que `main.ts` y una base vacía. */
export async function createTestApp(): Promise<TestContext> {
  const mp = fakeMercadoPago();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MercadoPagoClient)
    .useValue(mp)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: ['error'],
  });
  configureApp(app);
  await app.init();

  const ds = app.get(DataSource);
  await ds.synchronize(true); // borra y recrea el esquema de la base de test

  return { app, ds, mp, http: () => request(app.getHttpServer()) };
}

// ─── Fixtures ──────────────────────────────────────────────────────────────

export async function createUser(
  ds: DataSource,
  overrides: Partial<User> = {},
): Promise<User> {
  const repo = ds.getRepository(User);
  return repo.save(
    repo.create({
      email: `user-${randomUUID().slice(0, 8)}@test.dev`,
      passwordHash: await bcrypt.hash(PASSWORD, 4),
      firstName: 'Ana',
      lastName: 'Test',
      role: UserRole.CUSTOMER,
      isEmailVerified: true,
      needsOnboarding: false,
      ...overrides,
    }),
  );
}

/** Crea el usuario, inicia sesión por HTTP y devuelve su access token. */
export async function loginAs(
  ctx: TestContext,
  role: UserRole = UserRole.CUSTOMER,
): Promise<{ user: User; token: string; auth: { Authorization: string } }> {
  const user = await createUser(ctx.ds, { role });
  const res = await ctx
    .http()
    .post('/api/v1/auth/login')
    .send({ email: user.email, password: PASSWORD })
    .expect(200);
  const token = (res.body as { accessToken: string }).accessToken;
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
}

export async function createVariant(
  ds: DataSource,
  opts: { price?: string; stock?: number } = {},
): Promise<ProductVariant> {
  const suffix = randomUUID().slice(0, 8);
  const category = await ds.getRepository(Category).save({
    name: `Categoría ${suffix}`,
    slug: `categoria-${suffix}`,
  });
  const product = await ds.getRepository(Product).save({
    name: `Remera ${suffix}`,
    slug: `remera-${suffix}`,
    description: 'Remera de test',
    basePriceArs: opts.price ?? '10000.00',
    categoryId: category.id,
    isActive: true,
  });
  return ds.getRepository(ProductVariant).save({
    sku: `SKU-${suffix}`,
    size: 'M',
    color: 'Arena',
    colorCode: '#DCCFBF',
    priceArs: opts.price ?? '10000.00',
    stock: opts.stock ?? 5,
    productId: product.id,
  });
}

export function createCoupon(
  ds: DataSource,
  overrides: Partial<Coupon> = {},
): Promise<Coupon> {
  return ds.getRepository(Coupon).save({
    code: `TEST${randomUUID().slice(0, 6).toUpperCase()}`,
    discountType: DiscountType.PERCENTAGE,
    discountValue: '10.00',
    isActive: true,
    ...overrides,
  });
}

// ─── Webhook de Mercado Pago ───────────────────────────────────────────────

/** Header `x-signature` válido para el secreto de test (mismo algoritmo que MP). */
export function signWebhook(dataId: string, requestId: string): string {
  const ts = Math.floor(Date.now() / 1000).toString();
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const v1 = createHmac('sha256', process.env['MERCADOPAGO_WEBHOOK_SECRET']!)
    .update(manifest)
    .digest('hex');
  return `ts=${ts},v1=${v1}`;
}

export function sendWebhook(
  ctx: TestContext,
  dataId: string,
  requestId: string = randomUUID(),
  signature: string = signWebhook(dataId, requestId),
) {
  return ctx
    .http()
    .post(`/api/v1/payments/webhook?data.id=${dataId}&type=payment`)
    .set('x-signature', signature)
    .set('x-request-id', requestId)
    .send({ type: 'payment', action: 'payment.updated', data: { id: dataId } });
}

export function approvedPayment(
  orderId: string,
  amount: number,
  overrides: Partial<MercadoPagoPayment> = {},
): MercadoPagoPayment {
  return {
    id: Math.floor(Math.random() * 1e9),
    status: 'approved',
    status_detail: 'accredited',
    currency_id: 'ARS',
    transaction_amount: amount,
    external_reference: orderId,
    ...overrides,
  };
}
