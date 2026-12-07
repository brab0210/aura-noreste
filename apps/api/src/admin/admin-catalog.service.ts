import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Brand } from '../catalog/entities/brand.entity';
import { Category } from '../catalog/entities/category.entity';
import { Color } from '../catalog/entities/color.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Size } from '../catalog/entities/size.entity';
import { found, guardConflicts, slugify } from './admin.utils';
import type {
  BrandDto,
  CategoryDto,
  ColorDto,
  SizeDto,
  UpdateCategoryDto,
  UpdateColorDto,
  UpdateSizeDto,
} from './dto/catalog.dto';

const DUPLICATED = { unique: 'Ya existe un registro con ese nombre o slug' };

/** Categorías y diccionarios (marcas, colores, talles). */
@Injectable()
export class AdminCatalogService {
  constructor(
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    @InjectRepository(Brand) private readonly brands: Repository<Brand>,
    @InjectRepository(Color) private readonly colors: Repository<Color>,
    @InjectRepository(Size) private readonly sizes: Repository<Size>,
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
  ) {}

  listCategories() {
    return this.categories.find({ order: { name: 'ASC' } });
  }

  createCategory(dto: CategoryDto) {
    const entity = this.categories.create({
      ...dto,
      slug: dto.slug ?? slugify(dto.name),
    });
    return guardConflicts(this.categories.save(entity), DUPLICATED);
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const category = found(
      await this.categories.findOne({ where: { id } }),
      'Categoría no encontrada',
    );
    Object.assign(category, dto);
    return guardConflicts(this.categories.save(category), DUPLICATED);
  }

  async deleteCategory(id: string): Promise<void> {
    const result = await guardConflicts(this.categories.delete({ id }), {
      reference: 'La categoría tiene productos asociados',
    });
    found(result.affected || null, 'Categoría no encontrada');
  }

  listBrands() {
    return this.brands.find({ order: { name: 'ASC' } });
  }

  createBrand(dto: BrandDto) {
    return guardConflicts(
      this.brands.save(this.brands.create(dto)),
      DUPLICATED,
    );
  }

  async updateBrand(id: string, dto: BrandDto) {
    const brand = found(
      await this.brands.findOne({ where: { id } }),
      'Marca no encontrada',
    );
    brand.name = dto.name;
    return guardConflicts(this.brands.save(brand), DUPLICATED);
  }

  async deleteBrand(id: string): Promise<void> {
    const result = await guardConflicts(this.brands.delete({ id }), {
      reference: 'La marca tiene productos asociados',
    });
    found(result.affected || null, 'Marca no encontrada');
  }

  listColors() {
    return this.colors.find({ order: { name: 'ASC' } });
  }

  createColor(dto: ColorDto) {
    return guardConflicts(
      this.colors.save(this.colors.create(dto)),
      DUPLICATED,
    );
  }

  async updateColor(id: string, dto: UpdateColorDto) {
    const color = found(
      await this.colors.findOne({ where: { id } }),
      'Color no encontrado',
    );
    const previousName = color.name;
    Object.assign(color, dto);
    const saved = await guardConflicts(this.colors.save(color), DUPLICATED);
    await this.variants.update(
      { color: previousName },
      { color: saved.name, ...(saved.code ? { colorCode: saved.code } : {}) },
    );
    return saved;
  }

  async deleteColor(id: string): Promise<void> {
    const color = found(
      await this.colors.findOne({ where: { id } }),
      'Color no encontrado',
    );
    if (await this.variants.count({ where: { color: color.name } })) {
      throw new ConflictException('Hay variantes que usan este color');
    }
    await this.colors.delete({ id });
  }

  listSizes() {
    return this.sizes.find({ order: { sortOrder: 'ASC', name: 'ASC' } });
  }

  createSize(dto: SizeDto) {
    return guardConflicts(this.sizes.save(this.sizes.create(dto)), DUPLICATED);
  }

  async updateSize(id: string, dto: UpdateSizeDto) {
    const size = found(
      await this.sizes.findOne({ where: { id } }),
      'Talle no encontrado',
    );
    const previousName = size.name;
    Object.assign(size, dto);
    const saved = await guardConflicts(this.sizes.save(size), DUPLICATED);
    await this.variants.update({ size: previousName }, { size: saved.name });
    return saved;
  }

  async deleteSize(id: string): Promise<void> {
    const size = found(
      await this.sizes.findOne({ where: { id } }),
      'Talle no encontrado',
    );
    if (await this.variants.count({ where: { size: size.name } })) {
      throw new ConflictException('Hay variantes que usan este talle');
    }
    await this.sizes.delete({ id });
  }
}
