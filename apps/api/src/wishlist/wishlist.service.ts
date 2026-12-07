import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Wishlist } from './entities/wishlist.entity';
import { WishlistItem } from './entities/wishlist-item.entity';
import { Product } from '../catalog/entities/product.entity';
import { PricingService } from '../promotions/pricing.service';
import type { AddWishlistItemDto } from './dto/add-wishlist-item.dto';

export interface WishlistLine {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  basePriceArs: string;
  /** Precio vigente con la mejor promoción. */
  finalPriceArs: string;
  discountPercentage: number;
  /** Falso si ninguna variante tiene stock. */
  inStock: boolean;
}

export interface WishlistView {
  items: WishlistLine[];
}

@Injectable()
export class WishlistService {
  constructor(
    @InjectRepository(Wishlist)
    private readonly wishlistRepo: Repository<Wishlist>,
    @InjectRepository(WishlistItem)
    private readonly itemRepo: Repository<WishlistItem>,
    @InjectRepository(Product)
    private readonly productRepo: Repository<Product>,
    private readonly pricing: PricingService,
  ) {}

  async getOrCreateWishlist(userId: string): Promise<Wishlist> {
    let wishlist = await this.wishlistRepo.findOne({ where: { userId } });
    if (!wishlist) {
      wishlist = this.wishlistRepo.create({ userId });
      wishlist = await this.wishlistRepo.save(wishlist);
    }
    return wishlist;
  }

  async getWishlist(userId: string): Promise<WishlistView> {
    return this.toView(await this.getOrCreateWishlist(userId));
  }

  async addItem(
    userId: string,
    dto: AddWishlistItemDto,
  ): Promise<WishlistView> {
    const wishlist = await this.getOrCreateWishlist(userId);

    const product = await this.productRepo.findOne({
      where: { id: dto.productId },
    });
    if (!product) throw new NotFoundException('Producto no encontrado');

    const existing = wishlist.items?.find((i) => i.productId === dto.productId);
    if (existing) {
      throw new ConflictException('El producto ya está en la lista de deseos');
    }

    const item = this.itemRepo.create({
      wishlistId: wishlist.id,
      productId: dto.productId,
    });
    await this.itemRepo.save(item);

    return this.toView(
      await this.wishlistRepo.findOneOrFail({ where: { id: wishlist.id } }),
    );
  }

  async removeItem(userId: string, productId: string): Promise<WishlistView> {
    const wishlist = await this.getOrCreateWishlist(userId);
    const item = wishlist.items?.find((i) => i.productId === productId);
    if (!item)
      throw new NotFoundException(
        'Producto no encontrado en la lista de deseos',
      );

    await this.itemRepo.remove(item);
    return this.toView(
      await this.wishlistRepo.findOneOrFail({ where: { id: wishlist.id } }),
    );
  }

  private async toView(wishlist: Wishlist): Promise<WishlistView> {
    const ids = (wishlist.items ?? []).map((i) => i.productId);
    if (!ids.length) return { items: [] };

    const products = await this.productRepo.find({
      where: { id: In(ids) },
      relations: { images: true, variants: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const promotions = await this.pricing.activePromotions();

    return {
      items: (wishlist.items ?? []).flatMap((item): WishlistLine[] => {
        const product = byId.get(item.productId);
        if (!product) return [];
        const image = [...(product.images ?? [])].sort(
          (a, b) => a.order - b.order,
        )[0];
        const price = this.pricing.priceFor(null, product, promotions);
        return [
          {
            productId: product.id,
            name: product.name,
            slug: product.slug,
            imageUrl: image?.url ?? null,
            basePriceArs: product.basePriceArs,
            finalPriceArs: price.finalPriceArs,
            discountPercentage: price.discountPercentage,
            inStock: (product.variants ?? []).some((v) => v.stock > 0),
          },
        ];
      }),
    };
  }
}
