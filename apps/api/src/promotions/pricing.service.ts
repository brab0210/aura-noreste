import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { fromCents, toCents } from '../common/money';
import { Gender } from '../catalog/entities/product.entity';
import { Promotion, PromotionScope } from './entities/promotion.entity';

/** Datos mínimos de un producto para resolver su precio. */
export interface PricedProduct {
  id: string;
  categoryId: string;
  gender: Gender;
  basePriceArs: string;
}

export interface PricedVariant {
  priceArs: string | null;
}

export interface ResolvedPrice {
  /** Precio sin promoción: el de la variante si lo tiene, si no el base del producto. */
  basePriceArs: string;
  /** Precio a cobrar con la mejor promoción vigente. */
  finalPriceArs: string;
  /** 0 si no hay promoción aplicable. */
  discountPercentage: number;
}

/**
 * Única fuente de verdad del precio vigente. Catálogo, favoritos, carrito y
 * checkout resuelven el precio acá, siempre en ARS y en el servidor.
 */
@Injectable()
export class PricingService {
  constructor(
    @InjectRepository(Promotion)
    private readonly promotionRepo: Repository<Promotion>,
  ) {}

  /** Promociones activas y dentro de su ventana de fechas. */
  async activePromotions(now: Date = new Date()): Promise<Promotion[]> {
    const active = await this.promotionRepo.find({
      where: { isActive: true },
    });
    return active.filter(
      (p) =>
        (!p.startsAt || p.startsAt <= now) && (!p.endsAt || p.endsAt >= now),
    );
  }

  /** Mayor porcentaje entre las promociones que aplican. No se acumulan. */
  bestDiscountPercentage(
    product: PricedProduct,
    promotions: Promotion[],
  ): number {
    return promotions.reduce(
      (best, promo) =>
        this.applies(promo, product)
          ? Math.max(best, promo.discountPercentage)
          : best,
      0,
    );
  }

  priceFor(
    variant: PricedVariant | null,
    product: PricedProduct,
    promotions: Promotion[],
  ): ResolvedPrice {
    const basePriceArs = variant?.priceArs ?? product.basePriceArs;
    const discountPercentage = this.bestDiscountPercentage(product, promotions);
    const finalCents = Math.round(
      (toCents(basePriceArs) * (100 - discountPercentage)) / 100,
    );
    return {
      basePriceArs,
      finalPriceArs: fromCents(finalCents),
      discountPercentage,
    };
  }

  private applies(promo: Promotion, product: PricedProduct): boolean {
    switch (promo.scope) {
      case PromotionScope.ALL:
        return true;
      case PromotionScope.CATEGORY:
        return promo.categoryId === product.categoryId;
      case PromotionScope.GENDER:
        return promo.gender === product.gender;
      case PromotionScope.PRODUCT:
        return promo.productId === product.id;
      default:
        return false;
    }
  }
}
