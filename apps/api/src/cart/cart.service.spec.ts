import { BadRequestException } from '@nestjs/common';

// @nestjs/typeorm es ESM y Jest (CJS) no lo carga; los tests son unitarios y no usan DI.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { CartService } from './cart.service';
import { PricingService } from '../promotions/pricing.service';
import {
  Promotion,
  PromotionScope,
} from '../promotions/entities/promotion.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { DiscountType } from '../promotions/entities/coupon.entity';

type Mock = jest.Mock<any, any>;

const makeVariant = (overrides: Partial<ProductVariant> = {}): ProductVariant =>
  ({
    id: 'v1',
    stock: 5,
    priceArs: null,
    product: { basePriceArs: '1000.00' },
    ...overrides,
  }) as unknown as ProductVariant;

describe('CartService', () => {
  let service: CartService;
  let cartRepo: {
    findOne: Mock;
    findOneOrFail: Mock;
    save: Mock;
    create: Mock;
    remove: Mock;
  };
  let itemRepo: { save: Mock; create: Mock; remove: Mock };
  let variantRepo: { findOne: Mock; find: Mock };
  let couponRepo: { findOne: Mock };
  let promotions: { validateCoupon: Mock };
  let promotionRepo: { find: Mock };

  beforeEach(() => {
    cartRepo = {
      findOne: jest.fn(),
      findOneOrFail: jest.fn(),
      save: jest.fn((c: object) => Promise.resolve(c)),
      create: jest.fn((c: object) => c),
      remove: jest.fn(),
    };
    itemRepo = {
      save: jest.fn((i: object) => Promise.resolve(i)),
      create: jest.fn((i: object) => i),
      remove: jest.fn(),
    };
    variantRepo = {
      findOne: jest.fn(),
      find: jest.fn(() => Promise.resolve([])),
    };
    couponRepo = { findOne: jest.fn() };
    promotions = { validateCoupon: jest.fn() };
    promotionRepo = { find: jest.fn(() => Promise.resolve([])) };

    service = new CartService(
      cartRepo as never,
      itemRepo as never,
      variantRepo as never,
      couponRepo as never,
      promotions as never,
      new PricingService(promotionRepo as never),
    );
  });

  describe('addItem', () => {
    it('usa el precio base del producto cuando la variante no tiene precio propio', async () => {
      const cart = { id: 'cart-1', items: [] };
      cartRepo.findOne.mockResolvedValueOnce(cart);
      cartRepo.findOneOrFail.mockResolvedValueOnce({ ...cart, items: [] });
      variantRepo.findOne.mockResolvedValueOnce(
        makeVariant({ priceArs: undefined }),
      );

      await service.addItem('user-1', null, { variantId: 'v1', quantity: 2 });

      expect(itemRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ priceSnapshot: '1000.00', quantity: 2 }),
      );
    });

    it('usa el precio propio de la variante si existe', async () => {
      cartRepo.findOne.mockResolvedValueOnce({ id: 'cart-1', items: [] });
      cartRepo.findOneOrFail.mockResolvedValueOnce({ id: 'cart-1', items: [] });
      variantRepo.findOne.mockResolvedValueOnce(
        makeVariant({ priceArs: '1500.50' }),
      );

      await service.addItem('user-1', null, { variantId: 'v1', quantity: 1 });

      expect(itemRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ priceSnapshot: '1500.50' }),
      );
    });

    it('rechaza cantidades que superan el stock', async () => {
      cartRepo.findOne.mockResolvedValueOnce({ id: 'cart-1', items: [] });
      variantRepo.findOne.mockResolvedValueOnce(makeVariant({ stock: 2 }));

      await expect(
        service.addItem('user-1', null, { variantId: 'v1', quantity: 3 }),
      ).rejects.toThrow(BadRequestException);
      expect(itemRepo.save).not.toHaveBeenCalled();
    });

    it('rechaza sumar al ítem existente si excede el stock', async () => {
      cartRepo.findOne.mockResolvedValueOnce({
        id: 'cart-1',
        items: [{ id: 'i1', variantId: 'v1', quantity: 4 }],
      });
      variantRepo.findOne.mockResolvedValueOnce(makeVariant({ stock: 5 }));

      await expect(
        service.addItem('user-1', null, { variantId: 'v1', quantity: 2 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('mergeGuestCart', () => {
    it('limita la cantidad fusionada al stock disponible', async () => {
      const userCart = {
        id: 'user-cart',
        items: [{ id: 'u1', variantId: 'v1', quantity: 3 }],
      };
      const guestCart = {
        id: 'guest-cart',
        items: [{ id: 'g1', variantId: 'v1', quantity: 4 }],
      };
      cartRepo.findOne.mockResolvedValueOnce(guestCart);
      cartRepo.findOne.mockResolvedValueOnce(userCart);
      cartRepo.findOneOrFail.mockResolvedValueOnce({ ...userCart });
      variantRepo.findOne.mockResolvedValueOnce(makeVariant({ stock: 5 }));

      await service.mergeGuestCart('user-1', 'guest-token');

      expect(userCart.items[0].quantity).toBe(5);
      expect(cartRepo.remove).toHaveBeenCalledWith(guestCart);
    });
  });

  describe('precios con promociones', () => {
    const allPromo = (pct: number) =>
      ({
        isActive: true,
        startsAt: null,
        endsAt: null,
        scope: PromotionScope.ALL,
        discountPercentage: pct,
      }) as Promotion;

    it('agrega al carrito con el precio promocional', async () => {
      promotionRepo.find.mockResolvedValue([allPromo(20)]);
      cartRepo.findOne.mockResolvedValueOnce({ id: 'cart-1', items: [] });
      cartRepo.findOneOrFail.mockResolvedValueOnce({ id: 'cart-1', items: [] });
      variantRepo.findOne.mockResolvedValueOnce(makeVariant());

      await service.addItem('user-1', null, { variantId: 'v1', quantity: 1 });

      expect(itemRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ priceSnapshot: '800.00' }),
      );
    });

    it('actualiza el precio de un ítem cuando cambia la promoción', async () => {
      promotionRepo.find.mockResolvedValue([allPromo(50)]);
      const item = {
        id: 'i1',
        variantId: 'v1',
        quantity: 2,
        priceSnapshot: '1000.00',
      };
      cartRepo.findOne.mockResolvedValueOnce({ id: 'cart-1', items: [item] });
      cartRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'cart-1',
        items: [item],
        couponCode: null,
      });
      variantRepo.find.mockResolvedValue([makeVariant()]);

      const result = await service.getCart('user-1', null);

      expect(itemRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ priceSnapshot: '500.00' }),
      );
      expect(result.totals.subtotal).toBe('1000.00');
    });

    it('al sacar la promoción el ítem vuelve al precio base', async () => {
      promotionRepo.find.mockResolvedValue([]);
      const item = {
        id: 'i1',
        variantId: 'v1',
        quantity: 2,
        priceSnapshot: '500.00',
      };
      cartRepo.findOne.mockResolvedValueOnce({ id: 'cart-1', items: [item] });
      cartRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'cart-1',
        items: [item],
        couponCode: null,
      });
      variantRepo.find.mockResolvedValue([makeVariant()]);

      const result = await service.getCart('user-1', null);

      expect(item.priceSnapshot).toBe('1000.00');
      expect(result.totals.subtotal).toBe('2000.00');
    });
  });

  describe('applyCoupon', () => {
    it('delega la validación del cupón a PromotionsService con el subtotal real', async () => {
      cartRepo.findOne.mockResolvedValueOnce({
        id: 'cart-1',
        items: [{ priceSnapshot: '2000.00', quantity: 2 }],
      });
      promotions.validateCoupon.mockResolvedValueOnce({ code: 'PROMO10' });
      cartRepo.findOneOrFail.mockResolvedValueOnce({ id: 'cart-1', items: [] });

      await service.applyCoupon('user-1', null, 'promo10');

      expect(promotions.validateCoupon).toHaveBeenCalledWith(
        { code: 'promo10' },
        'user-1',
        4000,
      );
    });
  });

  describe('totales', () => {
    it('calcula descuento porcentual del lado del servidor', async () => {
      cartRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'cart-1',
        couponCode: 'PROMO10',
        items: [{ priceSnapshot: '1000.00', quantity: 3 }],
      });
      couponRepo.findOne.mockResolvedValueOnce({
        code: 'PROMO10',
        discountType: DiscountType.PERCENTAGE,
        discountValue: '10.00',
      });

      const result = await service.getCart('user-1', null);

      expect(result.totals).toEqual({
        subtotal: '3000.00',
        discountAmount: '300.00',
        couponCode: 'PROMO10',
        total: '2700.00',
      });
    });

    it('nunca deja el total negativo con cupón fijo mayor al subtotal', async () => {
      cartRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'cart-1',
        couponCode: 'FIJO',
        items: [{ priceSnapshot: '500.00', quantity: 1 }],
      });
      couponRepo.findOne.mockResolvedValueOnce({
        code: 'FIJO',
        discountType: DiscountType.FIXED,
        discountValue: '9999.00',
      });

      const result = await service.getCart('user-1', null);

      expect(result.totals.total).toBe('0.00');
    });
  });

  describe('líneas del carrito', () => {
    it('marca stockIssue cuando la cantidad supera el stock actual', async () => {
      cartRepo.findOneOrFail.mockResolvedValueOnce({
        id: 'cart-1',
        couponCode: null,
        items: [
          { id: 'i1', variantId: 'v1', priceSnapshot: '1000.00', quantity: 4 },
        ],
      });
      variantRepo.find.mockResolvedValueOnce([
        {
          id: 'v1',
          size: 'M',
          color: 'Arena',
          stock: 2,
          product: {
            id: 'p1',
            name: 'Remera',
            slug: 'remera',
            basePriceArs: '1000.00',
            images: [],
          },
        },
      ]);

      const result = await service.getCart('user-1', null);

      expect(result.lines[0]).toEqual(
        expect.objectContaining({
          stock: 2,
          stockIssue: true,
          lineTotal: '4000.00',
        }),
      );
    });
  });
});
