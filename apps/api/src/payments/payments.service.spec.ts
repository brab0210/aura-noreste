import {
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac } from 'crypto';

// @nestjs/typeorm y @nestjs/config son ESM y Jest (CJS) no los carga; los tests son unitarios y no usan DI.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
}));
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

import { PaymentsService } from './payments.service';
import {
  PaymentStatus,
  WebhookEventStatus,
  mapMercadoPagoStatus,
} from './payments.enums';
import { OrderStatus } from '../orders/order.enums';

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const user = { id: 'user-1', email: 'ana@example.com', role: 'CUSTOMER' };

const makeOrder = (overrides: Record<string, unknown> = {}) => ({
  id: ORDER_ID,
  status: OrderStatus.PENDING_PAYMENT,
  totalArs: '5800.00',
  contactEmail: 'ana@example.com',
  expiresAt: new Date(Date.now() + 10 * 60_000),
  items: [{ quantity: 2 }, { quantity: 1 }],
  ...overrides,
});

const mpPayment = (overrides: Record<string, unknown> = {}) => ({
  id: 987654,
  status: 'approved',
  status_detail: 'accredited',
  currency_id: 'ARS',
  transaction_amount: 5800,
  external_reference: ORDER_ID,
  ...overrides,
});

function setup(env: Record<string, string> = {}) {
  const paymentRepo = {
    findOne: jest.fn(() => Promise.resolve(null)),
    create: jest.fn((x: object) => ({ ...x })),
    save: jest.fn((x: object) => Promise.resolve({ id: 'pay-1', ...x })),
  };
  const eventRepo = {
    findOne: jest.fn(() => Promise.resolve(null)),
    create: jest.fn((x: object) => ({ ...x })),
    save: jest.fn((x: object) => Promise.resolve({ id: 'evt-1', ...x })),
  };
  const orders = {
    getOrder: jest.fn(() => Promise.resolve(makeOrder())),
    findById: jest.fn(() => Promise.resolve(makeOrder())),
    confirmPayment: jest.fn(() => Promise.resolve({})),
  };
  const mercadoPago = {
    createPreference: jest.fn(() =>
      Promise.resolve({
        id: 'pref-1',
        init_point: 'https://mp/checkout/pref-1',
        sandbox_init_point: 'https://sandbox.mp/checkout/pref-1',
      }),
    ),
    getPayment: jest.fn(() => Promise.resolve(mpPayment())),
    findPaymentsByReference: jest.fn(() => Promise.resolve([mpPayment()])),
  };
  const config = {
    get: jest.fn((key: string, fallback?: string) => env[key] ?? fallback),
  };

  const alerts = { notify: jest.fn(() => Promise.resolve()) };

  const service = new PaymentsService(
    paymentRepo as never,
    eventRepo as never,
    orders as never,
    mercadoPago as never,
    config as never,
    alerts as never,
  );
  return { service, paymentRepo, eventRepo, orders, mercadoPago, alerts };
}

const notification = (overrides = {}) => ({
  type: 'payment',
  action: 'payment.updated',
  dataId: '987654',
  requestId: 'req-1',
  ...overrides,
});

describe('mapMercadoPagoStatus', () => {
  it('traduce los estados del proveedor', () => {
    expect(mapMercadoPagoStatus('approved')).toBe(PaymentStatus.APPROVED);
    expect(mapMercadoPagoStatus('in_process')).toBe(PaymentStatus.IN_PROCESS);
    expect(mapMercadoPagoStatus('rejected')).toBe(PaymentStatus.REJECTED);
    expect(mapMercadoPagoStatus('cancelled')).toBe(PaymentStatus.CANCELLED);
    expect(mapMercadoPagoStatus('refunded')).toBe(PaymentStatus.REFUNDED);
    expect(mapMercadoPagoStatus('charged_back')).toBe(
      PaymentStatus.CHARGED_BACK,
    );
    expect(mapMercadoPagoStatus('algo_nuevo')).toBe(PaymentStatus.PENDING);
  });
});

describe('PaymentsService.createPreference', () => {
  it('toma el monto de la orden en el servidor y guarda el intento', async () => {
    const { service, mercadoPago, paymentRepo } = setup({
      FRONTEND_URL: 'http://localhost:4200',
    });

    const view = await service.createPreference(user, ORDER_ID);

    expect(mercadoPago.createPreference).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: ORDER_ID,
        amountArs: '5800.00',
        payerEmail: 'ana@example.com',
        description: '3 prenda(s)',
        successUrl: `http://localhost:4200/checkout/resultado?orderId=${ORDER_ID}&result=success`,
      }),
    );
    expect(paymentRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        orderId: ORDER_ID,
        preferenceId: 'pref-1',
        amountArs: '5800.00',
        status: PaymentStatus.PENDING,
      }),
    );
    expect(view).toMatchObject({
      preferenceId: 'pref-1',
      checkoutUrl: 'https://mp/checkout/pref-1',
    });
  });

  it('reutiliza la preferencia pendiente en lugar de crear otra', async () => {
    const { service, mercadoPago, paymentRepo } = setup();
    paymentRepo.findOne.mockResolvedValueOnce({
      id: 'pay-old',
      preferenceId: 'pref-old',
      initPoint: 'https://mp/checkout/pref-old',
      sandboxInitPoint: null,
    } as never);

    const view = await service.createPreference(user, ORDER_ID);

    expect(mercadoPago.createPreference).not.toHaveBeenCalled();
    expect(view.preferenceId).toBe('pref-old');
  });

  it('rechaza una orden que no está pendiente de pago', async () => {
    const { service, orders } = setup();
    orders.getOrder.mockResolvedValueOnce(
      makeOrder({ status: OrderStatus.PAID }),
    );

    await expect(
      service.createPreference(user, ORDER_ID),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza una orden cuya reserva ya venció', async () => {
    const { service, orders, mercadoPago } = setup();
    orders.getOrder.mockResolvedValueOnce(
      makeOrder({ expiresAt: new Date(Date.now() - 1000) }),
    );

    await expect(
      service.createPreference(user, ORDER_ID),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(mercadoPago.createPreference).not.toHaveBeenCalled();
  });
});

describe('PaymentsService.handleWebhook', () => {
  it('confirma la orden cuando el pago aprobado coincide', async () => {
    const { service, orders, paymentRepo, eventRepo } = setup();

    await service.handleWebhook(notification());

    expect(orders.confirmPayment).toHaveBeenCalledWith(ORDER_ID);
    expect(paymentRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        providerPaymentId: '987654',
        status: PaymentStatus.APPROVED,
        amountArs: '5800.00',
      }),
    );
    expect(eventRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: WebhookEventStatus.PROCESSED }),
    );
  });

  it('un evento ya procesado se ignora sin consultar ni confirmar', async () => {
    const { service, orders, mercadoPago, eventRepo } = setup();
    eventRepo.findOne.mockResolvedValueOnce({
      status: WebhookEventStatus.PROCESSED,
    } as never);

    await service.handleWebhook(notification());

    expect(mercadoPago.getPayment).not.toHaveBeenCalled();
    expect(orders.confirmPayment).not.toHaveBeenCalled();
  });

  it('no confirma si el monto no coincide con la orden y marca devolución', async () => {
    const { alerts, service, orders, paymentRepo, mercadoPago } = setup();
    mercadoPago.getPayment.mockResolvedValueOnce(
      mpPayment({ transaction_amount: 100 }),
    );

    await service.handleWebhook(notification());

    expect(orders.confirmPayment).not.toHaveBeenCalled();
    expect(paymentRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        statusDetail: 'AMOUNT_MISMATCH',
        requiresRefund: true,
      }),
    );
    expect(alerts.notify).toHaveBeenCalledWith(
      'payment-requires-refund',
      expect.objectContaining({ reason: 'AMOUNT_MISMATCH' }),
    );
  });

  it('no confirma si la moneda no es ARS', async () => {
    const { service, orders, mercadoPago } = setup();
    mercadoPago.getPayment.mockResolvedValueOnce(
      mpPayment({ currency_id: 'USD' }),
    );

    await service.handleWebhook(notification());

    expect(orders.confirmPayment).not.toHaveBeenCalled();
  });

  it('un pago pendiente o rechazado no confirma la orden', async () => {
    const { service, orders, mercadoPago } = setup();
    mercadoPago.getPayment.mockResolvedValueOnce(
      mpPayment({ status: 'rejected' }),
    );

    await service.handleWebhook(notification());

    expect(orders.confirmPayment).not.toHaveBeenCalled();
  });

  it('si la venta no puede concretarse, marca devolución y no reintenta', async () => {
    const { service, orders, paymentRepo, eventRepo, alerts } = setup();
    orders.confirmPayment.mockRejectedValueOnce(
      new ConflictException('Stock no disponible para confirmar el pago'),
    );

    await expect(
      service.handleWebhook(notification()),
    ).resolves.toBeUndefined();

    expect(paymentRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ requiresRefund: true }),
    );
    expect(eventRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: WebhookEventStatus.PROCESSED }),
    );
    expect(alerts.notify).toHaveBeenCalledWith(
      'payment-requires-refund',
      expect.objectContaining({ orderId: ORDER_ID }),
    );
  });

  it('ignora eventos que no son de pago', async () => {
    const { service, mercadoPago, eventRepo } = setup();

    await service.handleWebhook(notification({ type: 'merchant_order' }));

    expect(mercadoPago.getPayment).not.toHaveBeenCalled();
    expect(eventRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: WebhookEventStatus.IGNORED }),
    );
  });

  it('ignora pagos sin referencia a una orden conocida', async () => {
    const { service, orders } = setup();
    orders.findById.mockResolvedValueOnce(null as never);

    await service.handleWebhook(notification());

    expect(orders.confirmPayment).not.toHaveBeenCalled();
  });

  it('si Mercado Pago falla, registra el error y relanza para que reintente', async () => {
    const { service, mercadoPago, eventRepo, alerts } = setup();
    mercadoPago.getPayment.mockRejectedValueOnce(new Error('timeout'));

    await expect(service.handleWebhook(notification())).rejects.toThrow(
      'timeout',
    );

    expect(eventRepo.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: WebhookEventStatus.FAILED,
        error: 'timeout',
      }),
    );
    expect(alerts.notify).toHaveBeenCalledWith(
      'webhook-processing-failed',
      expect.objectContaining({ error: 'timeout' }),
    );
  });

  it('el mismo pago llegando dos veces no duplica efectos: reusa la fila y confirma de forma idempotente', async () => {
    const { service, orders, paymentRepo } = setup();
    paymentRepo.findOne.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      providerPaymentId: '987654',
    } as never);

    await service.handleWebhook(notification({ requestId: 'req-1' }));
    await service.handleWebhook(notification({ requestId: 'req-2' }));

    expect(paymentRepo.create).not.toHaveBeenCalled();
    expect(orders.confirmPayment).toHaveBeenCalledTimes(2); // confirmPayment ya es idempotente
  });
});

describe('PaymentsService.assertValidSignature', () => {
  const sign = (manifest: string, secret: string) =>
    createHmac('sha256', secret).update(manifest).digest('hex');

  it('con secreto, rechaza una firma inválida', () => {
    const { service } = setup({ MERCADOPAGO_WEBHOOK_SECRET: 's3' });

    expect(() =>
      service.assertValidSignature({
        signatureHeader: 'ts=1,v1=abc',
        requestId: 'r',
        dataId: '1',
      }),
    ).toThrow(UnauthorizedException);
  });

  it('con secreto, acepta una firma válida', () => {
    const { service } = setup({ MERCADOPAGO_WEBHOOK_SECRET: 's3' });
    const v1 = sign('id:1;request-id:r;ts:99;', 's3');

    expect(() =>
      service.assertValidSignature({
        signatureHeader: `ts=99,v1=${v1}`,
        requestId: 'r',
        dataId: '1',
      }),
    ).not.toThrow();
  });

  it('en producción exige secreto configurado', () => {
    const { service } = setup({ NODE_ENV: 'production' });

    expect(() =>
      service.assertValidSignature({
        signatureHeader: undefined,
        requestId: undefined,
        dataId: undefined,
      }),
    ).toThrow(ServiceUnavailableException);
  });

  it('en desarrollo sin secreto no bloquea', () => {
    const { service } = setup({ NODE_ENV: 'development' });

    expect(() =>
      service.assertValidSignature({
        signatureHeader: undefined,
        requestId: undefined,
        dataId: undefined,
      }),
    ).not.toThrow();
  });
});

describe('PaymentsService.syncOrderPayment', () => {
  it('aplica los pagos de Mercado Pago y devuelve el estado actual', async () => {
    const { service, orders, mercadoPago, paymentRepo } = setup();
    orders.getOrder
      .mockResolvedValueOnce(makeOrder())
      .mockResolvedValueOnce(makeOrder({ status: OrderStatus.PAID }));
    paymentRepo.findOne
      .mockResolvedValueOnce(null) // por providerPaymentId
      .mockResolvedValueOnce(null) // intento sin pago asociado
      .mockResolvedValueOnce({ status: PaymentStatus.APPROVED } as never); // último pago

    const view = await service.syncOrderPayment(user, ORDER_ID);

    expect(mercadoPago.findPaymentsByReference).toHaveBeenCalledWith(ORDER_ID);
    expect(orders.confirmPayment).toHaveBeenCalledWith(ORDER_ID);
    expect(view).toEqual({
      orderId: ORDER_ID,
      orderStatus: OrderStatus.PAID,
      paymentStatus: PaymentStatus.APPROVED,
    });
  });

  it('sin pagos en Mercado Pago deja la orden como está', async () => {
    const { service, orders, mercadoPago } = setup();
    mercadoPago.findPaymentsByReference.mockResolvedValueOnce([]);

    const view = await service.syncOrderPayment(user, ORDER_ID);

    expect(orders.confirmPayment).not.toHaveBeenCalled();
    expect(view.orderStatus).toBe(OrderStatus.PENDING_PAYMENT);
    expect(view.paymentStatus).toBeNull();
  });
});
