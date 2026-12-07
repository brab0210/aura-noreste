import { DataSource } from 'typeorm';
import { Category } from '../catalog/entities/category.entity';
import { Product, Gender } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { ExchangeRate } from '../catalog/entities/exchange-rate.entity';
import {
  Promotion,
  PromotionScope,
} from '../promotions/entities/promotion.entity';
import * as dotenv from 'dotenv';
import * as path from 'path';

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
  entities: [
    Category,
    Product,
    ProductVariant,
    ProductImage,
    ExchangeRate,
    Promotion,
  ],
  synchronize: true,
});

const CATEGORIES_DATA = [
  {
    name: 'Remeras',
    slug: 'remeras',
    description: 'Prendas básicas de algodón puro y líneas relajadas.',
  },
  {
    name: 'Camisas',
    slug: 'camisas',
    description: 'Lino, poplín y texturas nobles para todo momento.',
  },
  {
    name: 'Pantalones',
    slug: 'pantalones',
    description: 'Cortes rectos, chinos y calces cómodos.',
  },
  {
    name: 'Vestidos',
    slug: 'vestidos',
    description: 'Fluidez, frescura y tonos tierra inspirados en el litoral.',
  },
];

const COLORS = [
  { name: 'Verde Yerba', code: '#526451' },
  { name: 'Arena', code: '#DCCFBF' },
  { name: 'Carbón', code: '#1F2621' },
  { name: 'Terracota', code: '#B96E51' },
];

const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

async function runSeed() {
  console.log('Conectando a la base de datos...');
  await AppDataSource.initialize();

  const categoryRepo = AppDataSource.getRepository(Category);
  const productRepo = AppDataSource.getRepository(Product);
  const variantRepo = AppDataSource.getRepository(ProductVariant);
  const imageRepo = AppDataSource.getRepository(ProductImage);
  const exchangeRepo = AppDataSource.getRepository(ExchangeRate);

  // 1. Guardar cotización inicial de referencia BNA
  const existingRate = await exchangeRepo.findOne({
    where: { currency: 'USD' },
  });
  if (!existingRate) {
    const rate = exchangeRepo.create({
      currency: 'USD',
      sellRate: '1625.00',
      buyRate: '1580.00',
      source: 'BNA',
    });
    await exchangeRepo.save(rate);
    console.log('Cotización BNA inicial registrada (ARS 1625.00).');
  }

  // 2. Crear Categorías
  const savedCategories: Record<string, Category> = {};
  for (const catData of CATEGORIES_DATA) {
    let cat = await categoryRepo.findOne({ where: { slug: catData.slug } });
    if (!cat) {
      cat = categoryRepo.create(catData);
      cat = await categoryRepo.save(cat);
    }
    savedCategories[cat.slug] = cat;
  }
  console.log(`Categorías listas: ${Object.keys(savedCategories).length}`);

  // 2b. Promociones demo (sólo si todavía no hay ninguna)
  const promotionRepo = AppDataSource.getRepository(Promotion);
  if ((await promotionRepo.count()) === 0) {
    await promotionRepo.save([
      promotionRepo.create({
        name: 'Otoño en remeras',
        discountPercentage: 15,
        scope: PromotionScope.CATEGORY,
        categoryId: savedCategories['remeras'].id,
      }),
      promotionRepo.create({
        name: 'Semana mujer',
        discountPercentage: 10,
        scope: PromotionScope.GENDER,
        gender: Gender.WOMEN,
      }),
    ]);
    console.log('Promociones demo creadas.');
  }

  // 3. Generar 52 productos
  const currentCount = await productRepo.count();
  console.log(`Productos existentes en base: ${currentCount}`);
  if (currentCount >= 50) {
    console.log(
      `Ya existen ${currentCount} productos en la base de datos. Saltando seed.`,
    );
    await AppDataSource.destroy();
    return;
  }

  // Limpiar productos previos si quedó una corrida parcial
  if (currentCount > 0) {
    console.log(
      'Limpiando registros parciales previos para asegurar seed limpio...',
    );
    await variantRepo.createQueryBuilder().delete().execute();
    await imageRepo.createQueryBuilder().delete().execute();
    await productRepo.createQueryBuilder().delete().execute();
  }

  const prefixes = [
    'Aura',
    'Monte',
    'Bruma',
    'Selva',
    'Litoral',
    'Alba',
    'Paraná',
    'Río',
    'Iberá',
    'Tierra',
    'Misiones',
    'Norte',
    'Horizonte',
  ];

  console.log('Preparando lote de 52 productos...');
  const productsToSave: Product[] = [];

  for (const [slug, category] of Object.entries(savedCategories)) {
    for (let i = 0; i < prefixes.length; i++) {
      const prefix = prefixes[i];
      const name = `${category.name.slice(0, -1)} ${prefix} ${i + 1}`;
      const prodSlug = `${slug}-${prefix.toLowerCase()}-${i + 1}`;

      const basePrice = Math.floor(
        35000 +
          i * 4500 +
          (slug === 'vestidos' || slug === 'camisas' ? 25000 : 0),
      );
      const gender =
        i % 2 === 0 ? Gender.WOMEN : i % 3 === 0 ? Gender.MEN : Gender.UNISEX;

      const product = productRepo.create({
        name,
        slug: prodSlug,
        description: `Prenda diseñada con fibras naturales y acabados cuidados. Perfecta para combinar con la línea ${category.name} de Aura Noreste.`,
        basePriceArs: basePrice.toFixed(2),
        gender,
        isActive: true,
        isFeatured: i < 3,
        categoryId: category.id,
      });

      productsToSave.push(product);
    }
  }

  // Guardar todos los productos en una sola llamada en lote
  const savedProducts = await productRepo.save(productsToSave);
  console.log(
    `Guardados ${savedProducts.length} productos en la base de datos.`,
  );

  console.log('Preparando imágenes y variantes...');
  const allImages: ProductImage[] = [];
  const allVariants: ProductVariant[] = [];

  for (let idx = 0; idx < savedProducts.length; idx++) {
    const prod = savedProducts[idx];
    allImages.push(
      imageRepo.create({
        url: `https://placehold.co/800x1000/526451/F7F3EC.png?text=${encodeURIComponent(prod.name)}+1`,
        altText: `${prod.name} vista frontal`,
        order: 0,
        productId: prod.id,
      }),
      imageRepo.create({
        url: `https://placehold.co/800x1000/DCCFBF/1F2621.png?text=${encodeURIComponent(prod.name)}+2`,
        altText: `${prod.name} detalle`,
        order: 1,
        productId: prod.id,
      }),
    );

    const selectedColors = COLORS.slice(0, 2);
    const selectedSizes = SIZES.slice(0, 3);

    for (const color of selectedColors) {
      for (const size of selectedSizes) {
        const sku = `AN-${prod.slug.toUpperCase()}-${color.name.slice(0, 2).toUpperCase()}-${size}`;
        allVariants.push(
          variantRepo.create({
            sku,
            size,
            color: color.name,
            colorCode: color.code,
            priceArs: prod.basePriceArs,
            stock: 10 + (idx % 15),
            productId: prod.id,
          }),
        );
      }
    }
  }

  // Guardar en lotes rápidos
  await imageRepo.save(allImages, { chunk: 50 });
  console.log(`Guardadas ${allImages.length} imágenes.`);

  await variantRepo.save(allVariants, { chunk: 50 });
  console.log(`Guardadas ${allVariants.length} variantes.`);

  console.log('Seed completado con éxito total.');
  await AppDataSource.destroy();
}

runSeed().catch((err) => {
  console.error('Error durante la ejecución del seed:', err);
  process.exit(1);
});
