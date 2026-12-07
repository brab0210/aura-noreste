import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { Category } from './entities/category.entity';
import { ExchangeRate } from './entities/exchange-rate.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { PricingService } from '../promotions/pricing.service';
import type { Promotion } from '../promotions/entities/promotion.entity';

/** Variante con su precio vigente ya resuelto en el servidor. */
export type VariantView = ProductVariant & {
  finalPriceArs: string;
  discountPercentage: number;
};

/** Producto con precio vigente: `finalPriceArs` ya incluye la mejor promoción. */
export type ProductView = Omit<Product, 'variants'> & {
  finalPriceArs: string;
  discountPercentage: number;
  variants: VariantView[];
};

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(ExchangeRate)
    private readonly exchangeRateRepo: Repository<ExchangeRate>,
    private readonly pricing: PricingService,
  ) {}

  async findAllCategories(): Promise<Category[]> {
    return this.categoryRepo.find({ order: { name: 'ASC' } });
  }

  async findAllProducts(categorySlug?: string): Promise<ProductView[]> {
    const qb = this.productRepo
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.variants', 'variants')
      .leftJoinAndSelect('product.images', 'images')
      .where('product.isActive = :isActive', { isActive: true });

    if (categorySlug) {
      qb.andWhere('category.slug = :categorySlug', { categorySlug });
    }

    qb.orderBy('images.order', 'ASC');
    const [products, promotions] = await Promise.all([
      qb.getMany(),
      this.pricing.activePromotions(),
    ]);
    return products.map((p) => this.toView(p, promotions));
  }

  async findProductBySlug(slug: string): Promise<ProductView> {
    const product = await this.productRepo.findOne({
      where: { slug, isActive: true },
      relations: {
        category: true,
        brand: true,
        variants: true,
        images: true,
      },
      order: { images: { order: 'ASC' } },
    });

    if (!product) {
      throw new NotFoundException(`Producto con slug ${slug} no encontrado`);
    }

    return this.toView(product, await this.pricing.activePromotions());
  }

  private toView(product: Product, promotions: Promotion[]): ProductView {
    const resolved = this.pricing.priceFor(null, product, promotions);
    return {
      ...product,
      finalPriceArs: resolved.finalPriceArs,
      discountPercentage: resolved.discountPercentage,
      variants: (product.variants ?? []).map((variant) => ({
        ...variant,
        finalPriceArs: this.pricing.priceFor(variant, product, promotions)
          .finalPriceArs,
        discountPercentage: resolved.discountPercentage,
      })),
    };
  }

  async getLatestExchangeRate(): Promise<ExchangeRate | null> {
    return this.exchangeRateRepo.findOne({
      where: { currency: 'USD' },
      order: { fetchedAt: 'DESC' },
    });
  }
}
