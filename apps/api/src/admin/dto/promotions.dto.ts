import { PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Gender } from '../../catalog/entities/product.entity';
import { DiscountType } from '../../promotions/entities/coupon.entity';
import { PromotionScope } from '../../promotions/entities/promotion.entity';
import { MONEY_RE } from './catalog.dto';
import { SanitizeText } from '../../common/sanitize';

export class CouponDto {
  @Matches(/^[A-Z0-9_-]{3,64}$/, {
    message: 'code: 3 a 64 caracteres, mayúsculas, números, guion o guion bajo',
  })
  code: string;

  @IsEnum(DiscountType)
  discountType: DiscountType;

  @Matches(MONEY_RE)
  discountValue: string;

  @IsOptional()
  @Matches(MONEY_RE)
  minOrderAmount?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxUsages?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxUsagesPerUser?: number | null;

  @IsOptional()
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @IsISO8601()
  expiresAt?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
export class UpdateCouponDto extends PartialType(CouponDto) {}

export class PromotionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @SanitizeText()
  name: string;

  @IsInt()
  @Min(1)
  @Max(100)
  discountPercentage: number;

  @IsEnum(PromotionScope)
  scope: PromotionScope;

  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender | null;

  @IsOptional()
  @IsUUID()
  productId?: string | null;

  @IsOptional()
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @IsISO8601()
  endsAt?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
export class UpdatePromotionDto extends PartialType(PromotionDto) {}
