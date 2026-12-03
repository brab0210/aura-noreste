import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Coupon } from './entities/coupon.entity';
import { CouponUsage } from './entities/coupon-usage.entity';
import { Promotion } from './entities/promotion.entity';
import { PromotionsService } from './promotions.service';
import { PricingService } from './pricing.service';
import { PromotionsController } from './promotions.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Coupon, CouponUsage, Promotion])],
  controllers: [PromotionsController],
  providers: [PromotionsService, PricingService],
  exports: [PromotionsService, PricingService],
})
export class PromotionsModule {}
