// @nestjs/typeorm es ESM y Jest (CJS) no lo carga; los tests son unitarios y no usan DI.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { PricingService, type PricedProduct } from './pricing.service';
import { Promotion, PromotionScope } from './entities/promotion.entity';
import { Gender } from '../catalog/entities/product.entity';

const product: PricedProduct = {
  id: 'p1',
  categoryId: 'c1',
  gender: Gender.WOMEN,
  basePriceArs: '45000.00',
};

const promo = (overrides: Partial<Promotion>): Promotion =>
  ({
    name: 'promo',
    isActive: true,
    startsAt: null,
    endsAt: null,
    categoryId: null,
    gender: null,
    productId: null,
    ...overrides,
  }) as Promotion;

describe('PricingService', () => {
  const find = jest.fn<Promise<Promotion[]>, []>();
  const service = new PricingService({ find } as never);

  describe('priceFor', () => {
    it('sin promociones el precio final es el base', () => {
      expect(service.priceFor(null, product, [])).toEqual({
        basePriceArs: '45000.00',
        finalPriceArs: '45000.00',
        discountPercentage: 0,
      });
    });

    it('aplica el porcentaje de una promoción por categoría', () => {
      const result = service.priceFor(null, product, [
        promo({
          discountPercentage: 15,
          scope: PromotionScope.CATEGORY,
          categoryId: 'c1',
        }),
      ]);
      expect(result.finalPriceArs).toBe('38250.00');
      expect(result.discountPercentage).toBe(15);
      expect(result.basePriceArs).toBe('45000.00');
    });

    it('no acumula: gana la de mayor porcentaje', () => {
      const result = service.priceFor(null, product, [
        promo({ discountPercentage: 10, scope: PromotionScope.ALL }),
        promo({
          discountPercentage: 30,
          scope: PromotionScope.GENDER,
          gender: Gender.WOMEN,
        }),
        promo({
          discountPercentage: 20,
          scope: PromotionScope.PRODUCT,
          productId: 'p1',
        }),
      ]);
      expect(result.discountPercentage).toBe(30);
      expect(result.finalPriceArs).toBe('31500.00');
    });

    it('ignora promociones de otra categoría, género o producto', () => {
      const result = service.priceFor(null, product, [
        promo({
          discountPercentage: 40,
          scope: PromotionScope.CATEGORY,
          categoryId: 'otra',
        }),
        promo({
          discountPercentage: 40,
          scope: PromotionScope.GENDER,
          gender: Gender.MEN,
        }),
        promo({
          discountPercentage: 40,
          scope: PromotionScope.PRODUCT,
          productId: 'otro',
        }),
      ]);
      expect(result.discountPercentage).toBe(0);
      expect(result.finalPriceArs).toBe('45000.00');
    });

    it('parte del precio propio de la variante cuando lo tiene', () => {
      const result = service.priceFor({ priceArs: '50000.00' }, product, [
        promo({ discountPercentage: 10, scope: PromotionScope.ALL }),
      ]);
      expect(result.basePriceArs).toBe('50000.00');
      expect(result.finalPriceArs).toBe('45000.00');
    });

    it('redondea al centavo', () => {
      const result = service.priceFor(
        null,
        { ...product, basePriceArs: '999.99' },
        [promo({ discountPercentage: 15, scope: PromotionScope.ALL })],
      );
      expect(result.finalPriceArs).toBe('849.99');
    });

    it('un 100% deja el precio en cero', () => {
      const result = service.priceFor(null, product, [
        promo({ discountPercentage: 100, scope: PromotionScope.ALL }),
      ]);
      expect(result.finalPriceArs).toBe('0.00');
    });
  });

  describe('activePromotions', () => {
    const now = new Date('2026-06-15T12:00:00Z');

    it('filtra por ventana de fechas y quita las vencidas o futuras', async () => {
      find.mockResolvedValueOnce([
        promo({ name: 'vigente' }),
        promo({
          name: 'con fechas',
          startsAt: new Date('2026-06-01'),
          endsAt: new Date('2026-06-30'),
        }),
        promo({ name: 'futura', startsAt: new Date('2026-07-01') }),
        promo({ name: 'vencida', endsAt: new Date('2026-06-01') }),
      ]);

      const active = await service.activePromotions(now);

      expect(active.map((p) => p.name)).toEqual(['vigente', 'con fechas']);
    });

    it('sólo consulta promociones marcadas como activas', async () => {
      find.mockResolvedValueOnce([]);
      await service.activePromotions(now);
      expect(find).toHaveBeenLastCalledWith({ where: { isActive: true } });
    });
  });
});
