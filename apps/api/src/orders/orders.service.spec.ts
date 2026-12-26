import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

// @nestjs/typeorm es ESM y Jest (CJS) no lo carga; los tests son unitarios y no usan DI.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  InjectDataSource: () => () => undefined,
}));
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

import { OrdersService } from './orders.service';
import { ShippingService } from '../shipping/shipping.service';
import { PricingService } from '../promotions/pricing.service';
import {
  Promotion,
  PromotionScope,
} from '../promotions/entities/promotion.entity';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Product } from '../catalog/entities/product.entity';
import { ExchangeRate } from '../catalog/entities/exchange-rate.entity';
import { Coupon, DiscountType } from '../promotions/entities/coupon.entity';
import { DeliveryMethod, OrderStatus, ReservationStatus } from './order.enums';
import type { CheckoutDto } from './dto/checkout.dto';

type Mock = jest.Mock<any, any>;

const user = { id: 'user-1', email: 'ana@example.com', role: 'CUSTOMER' };

const deliveryDto = (overrides: Partial<CheckoutDto> = {}): CheckoutDto => ({
  deliveryMethod: DeliveryMethod.DELIVERY,
  contactName: 'Ana Pérez',
  contactPhone: '+54 3764 123456',
  address: {
    street: 'Av. Corrientes',
    number: '1500',
    city: 'Posadas',
    province: 'Misiones',
    postalCode: '3300',
  },
  ...overrides,
});

function setup(
  opts: {
    stock?: number;
    unitPrice?: string;
    quantity?: number;
    couponCode?: string | null;
    reserved?: number;
    promotions?: Partial<Promotion>[];
  } = {},
) {
  const {
    stock = 5,
    unitPrice = '1000.00',
    quantity = 2,
    couponCode = null,
    reserved = 0,
    promotions: activePromotions = [],
  } = opts;

  const variant = {
    id: 'v1',
    productId: 'p1',
    sku: 'SKU-1',
    size: 'M',
    color: 'Arena',
    stock,
    priceArs: unitPrice,
  };
  const product = {
    id: 'p1',
    name: 'Remera Aura',
    isActive: true,
    categoryId: 'c1',
    gender: 'WOMEN',
    basePriceArs: unitPrice,
    images: [{ url: 'https://img/1.png', order: 0 }],
  };

  const manager = {
    find: jest.fn<Promise<unknown[]>, [unknown]>((entity) => {
      if (entity === Product) return Promise.resolve([product]);
      return Promise.resolve([]);
    }),
    findOne: jest.fn<Promise<unknown>, [unknown]>((entity) => {
      if (entity === ExchangeRate) {
        return Promise.resolve({
          sellRate: '1625.00',
          fetchedAt: new Date('2026-01-01'),
        });
      }
      return Promise.resolve(null);
    }),
    create: jest.fn((_entity: unknown, data: object) => ({ ...data })),
    save: jest.fn((x: object | object[]) =>
      Promise.resolve(Array.isArray(x) ? x : { id: 'order-1', ...x }),
    ),
    update: jest.fn(() => Promise.resolve()),
    decrement: jest.fn(() => Promise.resolve()),
    increment: jest.fn(() => Promise.resolve()),
    delete: jest.fn(() => Promise.resolve()),
    count: jest.fn(() => Promise.resolve(0)),
  };

  const dataSource = {
    transaction: jest.fn((cb: (m: typeof manager) => unknown) =>
      Promise.resolve(cb(manager)),
    ),
  };
  const orderRepo = {
    findOne: jest.fn(),
    find: jest.fn(() => Promise.resolve([])),
    findOneOrFail: jest.fn(() => Promise.resolve({ id: 'order-1' })),
  };
  const cartService = {
    getCart: jest.fn(() =>
      Promise.resolve({
        cart: {
          id: 'cart-1',
          couponCode,
          items: [{ variantId: 'v1', quantity }],
        },
      }),
    ),
  };
  const promotions = { validateCoupon: jest.fn() };
  const promotionRepo = {
    find: jest.fn(() => Promise.resolve(activePromotions)),
  };
  const inventory = {
    releaseExpired: jest.fn(() => Promise.resolve([])),
    releaseForOrder: jest.fn(() => Promise.resolve()),
    lockVariants: jest.fn(() => Promise.resolve([variant])),
    reservedByVariant: jest.fn(() =>
      Promise.resolve(new Map(reserved ? [['v1', reserved]] : [])),
    ),
    reservationExpiry: jest.fn(() => new Date('2026-01-01T00:10:00Z')),
  };

  const service = new OrdersService(
    dataSource as never,
    orderRepo as never,
    cartService as never,
    promotions as never,
    new ShippingService(),
    inventory as never,
    new PricingService(promotionRepo as never),
  );

  return {
    service,
    manager,
    dataSource,
    orderRepo,
    cartService,
    promotions,
    inventory,
    variant,
  };
}

const savedOrder = (manager: { save: Mock }) =>
  (manager.save.mock.calls as [Record<string, unknown>][])[0][0];

describe('OrdersService.checkout', () => {
  it('calcula totales en el servidor y reserva el stock', async () => {
    const { service, manager, inventory } = setup({ quantity: 2 });

    await service.checkout(user, deliveryDto());

    const order = savedOrder(manager);
    expect(order).toMatchObject({
      userId: 'user-1',
      status: OrderStatus.PENDING_PAYMENT,
      subtotalArs: '2000.00',
      discountArs: '0.00',
      shippingArs: '3800.00', // zona Litoral y NEA, 2 unidades = 0,8 kg
      totalArs: '5800.00',
      contactEmail: 'ana@example.com',
      usdSellRate: '1625.00',
    });
    expect(order.items).toHaveLength(1);
    expect((order.items as { unitPriceArs: string }[])[0].unitPriceArs).toBe(
      '1000.00',
    );
    expect(inventory.lockVariants).toHaveBeenCalledWith(manager, ['v1']);

    const reservations = manager.save.mock.calls[1][0] as object[];
    expect(reservations[0]).toMatchObject({
      orderId: 'order-1',
      variantId: 'v1',
      quantity: 2,
      status: ReservationStatus.ACTIVE,
    });
  });

  it('rechaza el checkout con stock insuficiente descontando reservas vigentes', async () => {
    // stock 5, reservadas 4 por otros → disponible 1 < 2 pedidas
    const { service, manager } = setup({ stock: 5, reserved: 4, quantity: 2 });

    await expect(service.checkout(user, deliveryDto())).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([0, 1])('permite comprar con %i compras pagadas', async (paid) => {
    const { service, manager } = setup();
    manager.count.mockResolvedValueOnce(paid);

    await service.checkout(user, deliveryDto());

    expect(manager.count).toHaveBeenCalledWith(Order, {
      where: { userId: 'user-1', status: OrderStatus.PAID },
    });
    expect(manager.save).toHaveBeenCalled();
  });

  it('bloquea la tercera compra de un usuario no admin', async () => {
    const { service, manager } = setup();
    manager.count.mockResolvedValueOnce(2);

    await expect(service.checkout(user, deliveryDto())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('el admin no tiene límite de compras', async () => {
    const { service, manager } = setup();
    manager.count.mockResolvedValue(9);

    await service.checkout({ ...user, role: 'ADMIN' }, deliveryDto());

    expect(manager.save).toHaveBeenCalled();
  });

  it('rechaza un carrito vacío sin abrir transacción', async () => {
    const { service, cartService, dataSource } = setup();
    cartService.getCart.mockResolvedValueOnce({
      cart: { id: 'cart-1', couponCode: null, items: [] },
    });

    await expect(service.checkout(user, deliveryDto())).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('es idempotente: la misma Idempotency-Key devuelve la orden existente', async () => {
    const { service, orderRepo, dataSource } = setup();
    const existing = { id: 'order-existing' };
    orderRepo.findOne.mockResolvedValueOnce(existing);

    const result = await service.checkout(user, deliveryDto(), 'key-1');

    expect(result).toBe(existing);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('aplica un cupón porcentual calculado en el servidor', async () => {
    const { service, manager, promotions } = setup({
      quantity: 2,
      couponCode: 'SELVA10',
    });
    promotions.validateCoupon.mockResolvedValueOnce({
      code: 'SELVA10',
      discountType: DiscountType.PERCENTAGE,
      discountValue: '10.00',
    });

    await service.checkout(user, deliveryDto());

    expect(promotions.validateCoupon).toHaveBeenCalledWith(
      { code: 'SELVA10' },
      'user-1',
      2000,
    );
    expect(savedOrder(manager)).toMatchObject({
      discountArs: '200.00',
      couponCode: 'SELVA10',
      totalArs: '5600.00', // 1800 de mercadería + 3800 de envío
    });
  });

  it('el descuento fijo nunca supera el subtotal', async () => {
    const { service, manager, promotions } = setup({
      quantity: 1,
      couponCode: 'MEGA',
    });
    promotions.validateCoupon.mockResolvedValueOnce({
      code: 'MEGA',
      discountType: DiscountType.FIXED,
      discountValue: '99999.00',
    });

    await service.checkout(user, deliveryDto());

    expect(savedOrder(manager)).toMatchObject({
      discountArs: '1000.00',
      totalArs: '3800.00',
    });
  });

  it('envío gratis cuando la mercadería llega a ARS 100.000', async () => {
    const { service, manager } = setup({
      unitPrice: '60000.00',
      quantity: 2,
      stock: 10,
    });

    await service.checkout(user, deliveryDto());

    expect(savedOrder(manager)).toMatchObject({
      subtotalArs: '120000.00',
      shippingArs: '0.00',
      totalArs: '120000.00',
    });
  });

  it('retiro en punto: sin costo de envío ni tracking', async () => {
    const { service, manager } = setup();

    await service.checkout(
      user,
      deliveryDto({
        deliveryMethod: DeliveryMethod.PICKUP,
        address: undefined,
        pickupPointId: 'posadas-centro',
      }),
    );

    const order = savedOrder(manager);
    expect(order).toMatchObject({
      shippingArs: '0.00',
      pickupPointId: 'posadas-centro',
      shippingAddress: null,
    });
    expect(order.shipment).toMatchObject({ trackingCode: null });
  });

  it('rechaza un punto de retiro inexistente', async () => {
    const { service } = setup();

    await expect(
      service.checkout(
        user,
        deliveryDto({
          deliveryMethod: DeliveryMethod.PICKUP,
          pickupPointId: 'no-existe',
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cancela la orden pendiente previa del usuario al crear una nueva', async () => {
    const { service, manager, inventory } = setup();
    manager.find.mockImplementation((entity: unknown) => {
      if (entity === Product) {
        return Promise.resolve([
          {
            id: 'p1',
            name: 'Remera Aura',
            isActive: true,
            basePriceArs: '1000.00',
            images: [],
          },
        ]);
      }
      if (entity === Order) return Promise.resolve([{ id: 'order-old' }]);
      return Promise.resolve([]);
    });

    await service.checkout(user, deliveryDto());

    expect(inventory.releaseForOrder).toHaveBeenCalledWith(
      manager,
      'order-old',
      'SUPERSEDED',
    );
  });
});

describe('OrdersService.confirmPayment', () => {
  const pendingOrder = {
    id: 'order-1',
    userId: 'user-1',
    status: OrderStatus.PENDING_PAYMENT,
    couponCode: null,
  };

  const withOrder = (order: object | null, quantity = 2, stock = 5) => {
    const ctx = setup({ stock });
    ctx.manager.findOne.mockImplementation((entity: unknown) => {
      if (entity === Order) return Promise.resolve(order);
      return Promise.resolve(null);
    });
    ctx.manager.find.mockImplementation((entity: unknown) => {
      if (entity === OrderItem) {
        return Promise.resolve([{ variantId: 'v1', quantity }]);
      }
      return Promise.resolve([]);
    });
    return ctx;
  };

  it('descuenta stock, consume la reserva y marca la orden pagada', async () => {
    const { service, manager } = withOrder(pendingOrder);

    await service.confirmPayment('order-1');

    expect(manager.decrement).toHaveBeenCalledWith(
      expect.anything(),
      { id: 'v1' },
      'stock',
      2,
    );
    expect(manager.update).toHaveBeenCalledWith(
      expect.anything(),
      { orderId: 'order-1' },
      expect.objectContaining({ status: ReservationStatus.CONSUMED }),
    );
    expect(manager.update).toHaveBeenCalledWith(
      Order,
      { id: 'order-1' },
      expect.objectContaining({ status: OrderStatus.PAID }),
    );
  });

  it('es idempotente: una orden ya pagada no vuelve a descontar stock', async () => {
    const { service, manager } = withOrder({
      ...pendingOrder,
      status: OrderStatus.PAID,
    });

    await service.confirmPayment('order-1');

    expect(manager.decrement).not.toHaveBeenCalled();
  });

  it('no confirma si la reserva venció y ya no hay stock', async () => {
    const { service, manager } = withOrder(
      { ...pendingOrder, status: OrderStatus.EXPIRED },
      2,
      1,
    );

    await expect(service.confirmPayment('order-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(manager.decrement).not.toHaveBeenCalled();
  });

  it('registra el uso del cupón al confirmar el pago', async () => {
    const { service, manager } = withOrder({
      ...pendingOrder,
      couponCode: 'SELVA10',
    });
    manager.findOne.mockImplementation((entity: unknown) => {
      if (entity === Order) {
        return Promise.resolve({ ...pendingOrder, couponCode: 'SELVA10' });
      }
      if (entity === Coupon) return Promise.resolve({ id: 'coupon-1' });
      return Promise.resolve(null);
    });

    await service.confirmPayment('order-1');

    expect(manager.increment).toHaveBeenCalledWith(
      Coupon,
      { id: 'coupon-1' },
      'usagesCount',
      1,
    );
  });

  it('falla si la orden no existe', async () => {
    const { service } = withOrder(null);

    await expect(service.confirmPayment('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('OrdersService.cancelOrder', () => {
  const withOrder = (status: OrderStatus) => {
    const ctx = setup();
    ctx.manager.findOne.mockResolvedValue({ id: 'order-1', status });
    ctx.orderRepo.findOne.mockResolvedValue({ id: 'order-1', status });
    return ctx;
  };

  it('libera la reserva de una orden pendiente', async () => {
    const { service, inventory } = withOrder(OrderStatus.PENDING_PAYMENT);

    await service.cancelOrder('user-1', 'order-1');

    expect(inventory.releaseForOrder).toHaveBeenCalledWith(
      expect.anything(),
      'order-1',
      'USER_CANCELLED',
    );
  });

  it('no permite cancelar una orden pagada', async () => {
    const { service } = withOrder(OrderStatus.PAID);

    await expect(
      service.cancelOrder('user-1', 'order-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('cancelar dos veces no vuelve a liberar', async () => {
    const { service, inventory } = withOrder(OrderStatus.CANCELLED);

    await service.cancelOrder('user-1', 'order-1');

    expect(inventory.releaseForOrder).not.toHaveBeenCalled();
  });
});

describe('OrdersService.checkout con promociones', () => {
  const promo = (overrides: Partial<Promotion>): Partial<Promotion> => ({
    name: 'promo',
    isActive: true,
    startsAt: null,
    endsAt: null,
    categoryId: null,
    gender: null,
    productId: null,
    ...overrides,
  });

  const firstItem = (manager: { save: Mock }) =>
    (savedOrder(manager).items as { unitPriceArs: string }[])[0];

  it('cobra el precio con la promoción vigente, calculado en el servidor', async () => {
    const { service, manager } = setup({
      quantity: 2,
      promotions: [
        promo({
          discountPercentage: 15,
          scope: PromotionScope.CATEGORY,
          categoryId: 'c1',
        }),
      ],
    });

    await service.checkout(user, deliveryDto());

    expect(firstItem(manager).unitPriceArs).toBe('850.00');
    expect(savedOrder(manager)).toMatchObject({ subtotalArs: '1700.00' });
  });

  it('no acumula promociones: gana la de mayor porcentaje', async () => {
    const { service, manager } = setup({
      quantity: 2,
      promotions: [
        promo({
          discountPercentage: 15,
          scope: PromotionScope.CATEGORY,
          categoryId: 'c1',
        }),
        promo({ discountPercentage: 25, scope: PromotionScope.ALL }),
        promo({
          discountPercentage: 10,
          scope: PromotionScope.GENDER,
          gender: 'WOMEN' as Promotion['gender'],
        }),
      ],
    });

    await service.checkout(user, deliveryDto());

    expect(firstItem(manager).unitPriceArs).toBe('750.00');
    expect(savedOrder(manager)).toMatchObject({ subtotalArs: '1500.00' });
  });

  it('ignora promociones que no aplican al producto', async () => {
    const { service, manager } = setup({
      quantity: 2,
      promotions: [
        promo({
          discountPercentage: 50,
          scope: PromotionScope.CATEGORY,
          categoryId: 'otra-categoria',
        }),
      ],
    });

    await service.checkout(user, deliveryDto());

    expect(firstItem(manager).unitPriceArs).toBe('1000.00');
  });
});
