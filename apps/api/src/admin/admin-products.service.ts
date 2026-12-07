import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, IsNull, Not, Raw, Repository } from 'typeorm';
import type { FindOptionsWhere } from 'typeorm';
import { CartItem } from '../cart/entities/cart-item.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Product } from '../catalog/entities/product.entity';
import { InventoryReservation } from '../orders/entities/inventory-reservation.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { InventoryService } from '../orders/inventory.service';
import { found, guardConflicts, slugify } from './admin.utils';
import { StorageService } from './storage.service';
import type {
  ImageDto,
  ProductDto,
  ProductQueryDto,
  UpdateProductDto,
  UpdateVariantDto,
  VariantDto,
} from './dto/catalog.dto';

const PRODUCT_CONFLICTS = {
  unique: 'Ya existe un producto con ese slug',
  reference: 'La categoría o la marca no existe',
};
const SKU_CONFLICT = { unique: 'Ya existe una variante con ese SKU' };

@Injectable()
export class AdminProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
    @InjectRepository(ProductImage)
    private readonly images: Repository<ProductImage>,
    private readonly inventory: InventoryService,
    private readonly storage: StorageService,
  ) {}

  async list(query: ProductQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where: FindOptionsWhere<Product> = {
      archivedAt: query.status === 'archived' ? Not(IsNull()) : IsNull(),
    };
    if (query.status === 'published') where.isActive = true;
    if (query.status === 'draft') where.isActive = false;
    if (query.status === 'soldout') {
      // Publicados sin una sola variante con stock.
      where.isActive = true;
      where.id = Raw(
        (id) =>
          `NOT EXISTS (SELECT 1 FROM product_variants pv WHERE pv.product_id = ${id} AND pv.stock > 0)`,
      );
    }
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.search) {
      where.name = ILike(`%${query.search.replace(/[\\%_]/g, '\\$&')}%`);
    }
    const [items, total] = await this.products.findAndCount({
      where,
      relations: { category: true, brand: true, variants: true, images: true },
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return { items, total, page, limit };
  }

  async get(id: string): Promise<Product> {
    return found(
      await this.products.findOne({
        where: { id },
        relations: {
          category: true,
          brand: true,
          variants: true,
          images: true,
        },
        order: { images: { order: 'ASC' }, variants: { sku: 'ASC' } },
      }),
      'Producto no encontrado',
    );
  }

  /** Nace como borrador: publicar es un paso explícito. */
  async create(dto: ProductDto) {
    const product = this.products.create({
      ...dto,
      slug: dto.slug ?? slugify(dto.name),
      isActive: false,
    });
    const saved = await guardConflicts(
      this.products.save(product),
      PRODUCT_CONFLICTS,
    );
    return this.get(saved.id);
  }

  async update(id: string, dto: UpdateProductDto) {
    const product = await this.get(id);
    if (dto.isActive && !product.variants.length) {
      throw new ConflictException(
        'Agregá al menos una variante antes de publicar',
      );
    }
    await guardConflicts(
      this.products.update(
        { id },
        { ...dto, ...(dto.isActive ? { archivedAt: null } : {}) },
      ),
      PRODUCT_CONFLICTS,
    );
    return this.get(id);
  }

  /** Borrado lógico: el historial de pedidos sigue apuntando a sus variantes. */
  async archive(id: string): Promise<void> {
    const result = await this.products.update(
      { id },
      { isActive: false, archivedAt: new Date() },
    );
    found(result.affected || null, 'Producto no encontrado');
  }

  async createVariant(productId: string, dto: VariantDto) {
    await this.get(productId);
    const variant = this.variants.create({
      ...dto,
      priceArs: dto.priceArs ?? undefined,
      productId,
    });
    return guardConflicts(this.variants.save(variant), SKU_CONFLICT);
  }

  /** Bloquea la fila para no pisar un checkout en curso. */
  async updateVariant(id: string, dto: UpdateVariantDto) {
    return guardConflicts(
      this.variants.manager.transaction(async (manager) => {
        const variant = found(
          await manager.findOne(ProductVariant, {
            where: { id },
            lock: { mode: 'pessimistic_write' },
          }),
          'Variante no encontrada',
        );
        if (dto.stock !== undefined) {
          const byVariant = await this.inventory.reservedByVariant(
            manager,
            [id],
            new Date(),
          );
          const reserved = byVariant.get(id) ?? 0;
          if (dto.stock < reserved) {
            throw new ConflictException(
              `Hay ${reserved} unidad(es) reservadas: el stock no puede ser menor`,
            );
          }
        }
        Object.assign(variant, dto);
        return manager.save(variant);
      }),
      SKU_CONFLICT,
    );
  }

  async deleteVariant(id: string): Promise<void> {
    await this.variants.manager.transaction(async (manager) => {
      found(
        await manager.findOne(ProductVariant, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        }),
        'Variante no encontrada',
      );
      const used =
        (await manager.count(OrderItem, { where: { variantId: id } })) +
        (await manager.count(InventoryReservation, {
          where: { variantId: id },
        }));
      if (used) {
        throw new ConflictException(
          'La variante tiene pedidos asociados: dejá el stock en 0',
        );
      }
      await manager.delete(CartItem, { variantId: id });
      await manager.delete(ProductVariant, { id });
    });
  }

  async addImage(productId: string, buffer: Buffer, dto: ImageDto) {
    const product = await this.get(productId);
    const url = await this.storage.save(buffer);
    return this.images.save(
      this.images.create({
        productId,
        url,
        altText: dto.altText || product.name,
        order: product.images.length,
      }),
    );
  }

  async updateImage(id: string, dto: ImageDto) {
    const image = found(
      await this.images.findOne({ where: { id } }),
      'Imagen no encontrada',
    );
    Object.assign(image, dto);
    return this.images.save(image);
  }

  async deleteImage(id: string): Promise<void> {
    const image = found(
      await this.images.findOne({ where: { id } }),
      'Imagen no encontrada',
    );
    await this.images.delete({ id });
    await this.storage.remove(image.url);
  }
}
