import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Coupon, DiscountType } from '../promotions/entities/coupon.entity';
import {
  Promotion,
  PromotionScope,
} from '../promotions/entities/promotion.entity';
import { found, guardConflicts } from './admin.utils';
import type {
  CouponDto,
  PromotionDto,
  UpdateCouponDto,
  UpdatePromotionDto,
} from './dto/promotions.dto';

const DUPLICATED_CODE = { unique: 'Ya existe un cupón con ese código' };

const toDate = (value: string | null) => (value ? new Date(value) : null);

@Injectable()
export class AdminPromotionsService {
  constructor(
    @InjectRepository(Coupon) private readonly coupons: Repository<Coupon>,
    @InjectRepository(Promotion)
    private readonly promotions: Repository<Promotion>,
  ) {}

  listCoupons() {
    return this.coupons.find({ order: { createdAt: 'DESC' } });
  }

  createCoupon(dto: CouponDto) {
    return this.saveCoupon(this.coupons.create(), dto);
  }

  async updateCoupon(id: string, dto: UpdateCouponDto) {
    const coupon = found(
      await this.coupons.findOne({ where: { id } }),
      'Cupón no encontrado',
    );
    return this.saveCoupon(coupon, dto);
  }

  /** Un cupón ya usado se desactiva para conservar el historial. */
  async deleteCoupon(id: string): Promise<void> {
    const coupon = found(
      await this.coupons.findOne({ where: { id } }),
      'Cupón no encontrado',
    );
    if (coupon.usagesCount > 0) {
      await this.coupons.update({ id }, { isActive: false });
    } else {
      await this.coupons.delete({ id });
    }
  }

  listPromotions() {
    return this.promotions.find({ order: { createdAt: 'DESC' } });
  }

  createPromotion(dto: PromotionDto) {
    return this.savePromotion(this.promotions.create(), dto);
  }

  async updatePromotion(id: string, dto: UpdatePromotionDto) {
    const promotion = found(
      await this.promotions.findOne({ where: { id } }),
      'Promoción no encontrada',
    );
    return this.savePromotion(promotion, dto);
  }

  async deletePromotion(id: string): Promise<void> {
    const result = await this.promotions.delete({ id });
    found(result.affected || null, 'Promoción no encontrada');
  }

  private async saveCoupon(coupon: Coupon, dto: UpdateCouponDto) {
    const { startsAt, expiresAt, ...rest } = dto;
    Object.assign(coupon, rest);
    if (startsAt !== undefined) coupon.startsAt = toDate(startsAt);
    if (expiresAt !== undefined) coupon.expiresAt = toDate(expiresAt);

    const value = Number(coupon.discountValue);
    const isPercentage = coupon.discountType === DiscountType.PERCENTAGE;
    if (!(value > 0) || (isPercentage && value > 100)) {
      throw new BadRequestException(
        'El valor del descuento está fuera de rango',
      );
    }
    this.assertRange(coupon.startsAt, coupon.expiresAt);
    return guardConflicts(this.coupons.save(coupon), DUPLICATED_CODE);
  }

  private async savePromotion(promotion: Promotion, dto: UpdatePromotionDto) {
    const { startsAt, endsAt, ...rest } = dto;
    Object.assign(promotion, rest);
    if (startsAt !== undefined) promotion.startsAt = toDate(startsAt);
    if (endsAt !== undefined) promotion.endsAt = toDate(endsAt);

    // Sólo se conserva el destino que corresponde al alcance.
    const { scope } = promotion;
    promotion.categoryId =
      scope === PromotionScope.CATEGORY ? (promotion.categoryId ?? null) : null;
    promotion.gender =
      scope === PromotionScope.GENDER ? (promotion.gender ?? null) : null;
    promotion.productId =
      scope === PromotionScope.PRODUCT ? (promotion.productId ?? null) : null;
    if (
      scope !== PromotionScope.ALL &&
      !promotion.categoryId &&
      !promotion.gender &&
      !promotion.productId
    ) {
      throw new BadRequestException('Falta indicar a qué aplica la promoción');
    }
    this.assertRange(promotion.startsAt, promotion.endsAt);
    return this.promotions.save(promotion);
  }

  private assertRange(from: Date | null, to: Date | null) {
    if (from && to && from >= to) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior al inicio',
      );
    }
  }
}
