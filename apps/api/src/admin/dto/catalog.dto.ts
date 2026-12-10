import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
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
import { SanitizeText } from '../../common/sanitize';

export const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export class CategoryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @SanitizeText()
  name: string;

  @IsOptional()
  @Matches(SLUG_RE)
  @MaxLength(120)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @SanitizeText()
  description?: string;
}
export class UpdateCategoryDto extends PartialType(CategoryDto) {}

export class BrandDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @SanitizeText()
  name: string;
}

export class ColorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @SanitizeText()
  name: string;

  @IsOptional()
  @Matches(HEX_RE)
  code?: string;
}
export class UpdateColorDto extends PartialType(ColorDto) {}

export class SizeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @SanitizeText()
  name: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}
export class UpdateSizeDto extends PartialType(SizeDto) {}

export class ProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  @SanitizeText()
  name: string;

  @IsOptional()
  @Matches(SLUG_RE)
  @MaxLength(180)
  slug?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  @SanitizeText()
  description: string;

  @Matches(MONEY_RE)
  basePriceArs: string;

  @IsEnum(Gender)
  gender: Gender;

  @IsUUID()
  categoryId: string;

  /** `null` quita la marca. */
  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;
}

export class UpdateProductDto extends PartialType(ProductDto) {
  /** Publicar (true) o despublicar (false). */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ProductQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @SanitizeText()
  search?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsIn(['published', 'draft', 'archived', 'soldout'])
  status?: 'published' | 'draft' | 'archived' | 'soldout';
}

export class VariantDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  sku: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @SanitizeText()
  size: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  @SanitizeText()
  color: string;

  @IsOptional()
  @Matches(HEX_RE)
  colorCode?: string;

  /** `null` usa el precio base del producto. */
  @IsOptional()
  @Matches(MONEY_RE)
  priceArs?: string | null;

  @IsInt()
  @Min(0)
  @Max(100000)
  stock: number;
}
export class UpdateVariantDto extends PartialType(VariantDto) {}

export class ImageDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @SanitizeText()
  altText?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  order?: number;
}
