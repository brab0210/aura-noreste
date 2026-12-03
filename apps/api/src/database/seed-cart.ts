import { DataSource, In } from 'typeorm';
import { Product } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Category } from '../catalog/entities/category.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { ExchangeRate } from '../catalog/entities/exchange-rate.entity';
import * as dotenv from 'dotenv';
import * as path from 'path';

/**
 * Seed de variantes para probar el carrito. Idempotente: si el SKU ya existe, lo omite.
 * Agrega variantes a los primeros productos activos con casos de borde:
 *  - stock normal, stock 1 (límite), stock 0 (sin stock)
 *  - precio propio distinto del base (priceArs)
 * Requiere que el seed principal (`api:seed`) ya haya cargado productos.
 */

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'apps/api/.env') });

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  throw new Error('DATABASE_URL no está definida en las variables de entorno.');
}

const AppDataSource = new DataSource({
  type: 'postgres',
  url: dbUrl,
  ssl: { rejectUnauthorized: false },
  entities: [Category, Product, ProductVariant, ProductImage, ExchangeRate],
  synchronize: false,
});

const PRODUCTS_TO_USE = 4;

const CASES = [
  {
    tag: 'OK',
    size: 'M',
    color: 'Verde Yerba',
    colorCode: '#526451',
    stock: 10,
    priceOverride: false,
  },
  {
    tag: 'LIM',
    size: 'S',
    color: 'Verde Yerba',
    colorCode: '#526451',
    stock: 1,
    priceOverride: false,
  },
  {
    tag: 'SIN',
    size: 'L',
    color: 'Arena',
    colorCode: '#DCCFBF',
    stock: 0,
    priceOverride: false,
  },
  {
    tag: 'PRE',
    size: 'XL',
    color: 'Carbón',
    colorCode: '#1F2621',
    stock: 5,
    priceOverride: true,
  },
];

async function runCartSeed() {
  await AppDataSource.initialize();
  const productRepo = AppDataSource.getRepository(Product);
  const variantRepo = AppDataSource.getRepository(ProductVariant);

  const products = await productRepo.find({
    where: { isActive: true },
    order: { createdAt: 'ASC' },
    take: PRODUCTS_TO_USE,
  });
  if (products.length === 0) {
    console.log('No hay productos. Ejecutá primero `npm run api:seed`.');
    await AppDataSource.destroy();
    return;
  }

  const candidates: Partial<ProductVariant>[] = [];
  for (const product of products) {
    for (const c of CASES) {
      const sku = `AN-TEST-${product.slug.toUpperCase()}-${c.tag}`;
      candidates.push({
        sku,
        size: c.size,
        color: c.color,
        colorCode: c.colorCode,
        stock: c.stock,
        priceArs: c.priceOverride
          ? (parseFloat(product.basePriceArs) + 5000).toFixed(2)
          : product.basePriceArs,
        productId: product.id,
      });
    }
  }

  const existing = await variantRepo.find({
    where: { sku: In(candidates.map((c) => c.sku as string)) },
    select: { sku: true },
  });
  const existingSkus = new Set(existing.map((v) => v.sku));
  const toInsert = candidates.filter((c) => !existingSkus.has(c.sku as string));

  if (toInsert.length > 0) {
    await variantRepo.save(variantRepo.create(toInsert), { chunk: 50 });
  }
  console.log(
    `Variantes de prueba: ${toInsert.length} creadas, ${existingSkus.size} ya existían.`,
  );

  await AppDataSource.destroy();
}

runCartSeed().catch(async (err) => {
  console.error('Error en seed de carrito:', err);
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
  process.exit(1);
});
