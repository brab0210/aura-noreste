import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Coupon, DiscountType } from './entities/coupon.entity';
import { CouponUsage } from './entities/coupon-usage.entity';
import type { ValidateCouponDto } from './dto/validate-coupon.dto';

export interface CouponValidationResult {
  code: string;
  discountType: DiscountType;
  discountValue: string;
  message: string;
}

@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Coupon) private readonly couponRepo: Repository<Coupon>,
    @InjectRepository(CouponUsage)
    private readonly usageRepo: Repository<CouponUsage>,
  ) {}

  async validateCoupon(
    dto: ValidateCouponDto,
    userId: string | null,
    subtotal: number | null, // null = validación standalone, sin chequear mínimo
  ): Promise<CouponValidationResult> {
    const coupon = await this.couponRepo.findOne({
      where: { code: dto.code.toUpperCase(), isActive: true },
    });
    if (!coupon) throw new NotFoundException('Cupón no encontrado o inactivo');

    const now = new Date();
    if (coupon.startsAt && now < coupon.startsAt) {
      throw new BadRequestException('El cupón todavía no está vigente');
    }
    if (coupon.expiresAt && now > coupon.expiresAt) {
      throw new BadRequestException('El cupón ha expirado');
    }
    if (coupon.maxUsages !== null && coupon.usagesCount >= coupon.maxUsages) {
      throw new ConflictException(
        'El cupón ha alcanzado su límite de usos globales',
      );
    }
    if (
      subtotal !== null &&
      coupon.minOrderAmount !== null &&
      subtotal < parseFloat(coupon.minOrderAmount)
    ) {
      throw new BadRequestException(
        `El pedido mínimo para este cupón es $${coupon.minOrderAmount} ARS`,
      );
    }

    if (userId && coupon.maxUsagesPerUser !== null) {
      const userUsages = await this.usageRepo.count({
        where: { couponId: coupon.id, userId },
      });
      if (userUsages >= coupon.maxUsagesPerUser) {
        throw new ConflictException(
          'Has alcanzado el límite de usos para este cupón',
        );
      }
    }

    return {
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      message: 'Cupón válido',
    };
  }
}
