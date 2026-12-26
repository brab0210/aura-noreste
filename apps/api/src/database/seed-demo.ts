import AppDataSource from './data-source';
import { Category } from '../catalog/entities/category.entity';
import { Product, Gender } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { ExchangeRate } from '../catalog/entities/exchange-rate.entity';
import { Color } from '../catalog/entities/color.entity';
import { Size } from '../catalog/entities/size.entity';
import {
  Promotion,
  PromotionScope,
} from '../promotions/entities/promotion.entity';
import { Coupon, DiscountType } from '../promotions/entities/coupon.entity';

/**
 * Seed demo chico: 8 productos, 5 categorías, colores, talles, 2 promociones
 * (1 activa, 1 pausada) y 1 cupón. Idempotente: lo que ya existe se omite.
 * Corre sobre el esquema migrado (no usa synchronize). Para partir de cero:
 *   npm run db:reset -- --yes && npm run seed:demo
 *
 * Imágenes: fotos de Unsplash (licencia Unsplash, uso libre) enlazadas por URL.
 */
const img = (photo: string) =>
  `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=800&h=1000&q=80`;

const CATEGORIES = [
  {
    name: 'Remeras',
    slug: 'remeras',
    description: 'Algodón puro y líneas relajadas.',
  },
  {
    name: 'Camisas',
    slug: 'camisas',
    description: 'Texturas nobles para todo momento.',
  },
  {
    name: 'Pantalones',
    slug: 'pantalones',
    description: 'Calces cómodos y cortes anchos.',
  },
  {
    name: 'Vestidos',
    slug: 'vestidos',
    description: 'Fluidez y tonos tierra del litoral.',
  },
  {
    name: 'Tejidos',
    slug: 'tejidos',
    description: 'Punto suave para las noches frescas.',
  },
];

const COLORS = [
  { name: 'Blanco', code: '#F7F3EC' },
  { name: 'Verde Yerba', code: '#526451' },
  { name: 'Arena', code: '#DCCFBF' },
  { name: 'Carbón', code: '#1F2621' },
  { name: 'Terracota', code: '#B96E51' },
];

const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

interface DemoProduct {
  slug: string;
  name: string;
  category: string;
  gender: Gender;
  price: number;
  featured?: boolean;
  description: string;
  photo: string;
  colors: string[];
  sizes: string[];
}

const PRODUCTS: DemoProduct[] = [
  {
    slug: 'remera-algodon-blanca',
    name: 'Remera Algodón Blanca',
    category: 'remeras',
    gender: Gender.UNISEX,
    price: 28000,
    featured: true,
    description:
      'Remera básica de algodón peinado, cuello redondo y caída recta.',
    photo: 'photo-1651761179569-4ba2aa054997',
    colors: ['Blanco', 'Carbón'],
    sizes: ['S', 'M', 'L', 'XL'],
  },
  {
    slug: 'remera-verde-petroleo',
    name: 'Remera Verde Petróleo',
    category: 'remeras',
    gender: Gender.UNISEX,
    price: 31000,
    description:
      'Jersey de algodón con bolsillo al pecho y costuras reforzadas.',
    photo: 'photo-1633966887768-64f9a867bdba',
    colors: ['Verde Yerba', 'Arena'],
    sizes: ['S', 'M', 'L'],
  },
  {
    slug: 'camisa-calada-crudo',
    name: 'Camisa Calada Crudo',
    category: 'camisas',
    gender: Gender.MEN,
    price: 62000,
    featured: true,
    description: 'Camisa de algodón calado, manga larga y cuello camisero.',
    photo: 'photo-1794077980412-71919aebfe15',
    colors: ['Blanco', 'Arena'],
    sizes: ['M', 'L', 'XL'],
  },
  {
    slug: 'jean-ancho-azul',
    name: 'Jean Ancho Azul',
    category: 'pantalones',
    gender: Gender.WOMEN,
    price: 58000,
    description: 'Jean de tiro alto y pierna ancha, denim de peso medio.',
    photo: 'photo-1771012266254-9e58941dbb45',
    colors: ['Carbón'],
    sizes: ['XS', 'S', 'M', 'L'],
  },
  {
    slug: 'conjunto-estampado-litoral',
    name: 'Conjunto Estampado Litoral',
    category: 'pantalones',
    gender: Gender.WOMEN,
    price: 74000,
    description:
      'Camisola y pantalón ancho con estampado de inspiración litoraleña.',
    photo: 'photo-1769063382633-ef27742cf2a1',
    colors: ['Terracota', 'Arena'],
    sizes: ['S', 'M', 'L'],
  },
  {
    slug: 'vestido-camisero-terracota',
    name: 'Vestido Camisero Terracota',
    category: 'vestidos',
    gender: Gender.WOMEN,
    price: 69000,
    featured: true,
    description: 'Vestido camisero con cinto al talle y bolsillos de parche.',
    photo: 'photo-1789110853872-f416085557fa',
    colors: ['Terracota', 'Arena'],
    sizes: ['XS', 'S', 'M', 'L'],
  },
  {
    slug: 'caftan-verde-bordado',
    name: 'Caftán Verde Bordado',
    category: 'vestidos',
    gender: Gender.WOMEN,
    price: 98000,
    description: 'Caftán largo con bordado dorado en el escote y el frente.',
    photo: 'photo-1649109668399-f2aa27708952',
    colors: ['Verde Yerba'],
    sizes: ['S', 'M', 'L'],
  },
  {
    slug: 'buzo-tejido-arena',
    name: 'Buzo Tejido Arena',
    category: 'tejidos',
    gender: Gender.WOMEN,
    price: 66000,
    description: 'Buzo de punto suave con cuello redondo y mangas raglan.',
    photo: 'photo-1759229874914-c1ffdb3ebd0c',
    colors: ['Arena', 'Carbón'],
    sizes: ['S', 'M', 'L'],
  },
];

const initials = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase();

async function run(): Promise<void> {
  await AppDataSource.initialize();
  const m = AppDataSource.manager;

  if (!(await m.findOne(ExchangeRate, { where: { currency: 'USD' } }))) {
    await m.save(
      m.create(ExchangeRate, {
        currency: 'USD',
        sellRate: '1625.00',
        buyRate: '1580.00',
        source: 'BNA',
      }),
    );
  }

  for (const c of COLORS) {
    if (!(await m.findOne(Color, { where: { name: c.name } }))) {
      await m.save(m.create(Color, c));
    }
  }
  for (const [i, name] of SIZES.entries()) {
    if (!(await m.findOne(Size, { where: { name } }))) {
      await m.save(m.create(Size, { name, sortOrder: i }));
    }
  }

  const categories: Record<string, Category> = {};
  for (const c of CATEGORIES) {
    categories[c.slug] =
      (await m.findOne(Category, { where: { slug: c.slug } })) ??
      (await m.save(m.create(Category, c)));
  }

  const colorCode = new Map(COLORS.map((c) => [c.name, c.code]));
  let created = 0;
  const products: Record<string, Product> = {};
  for (const p of PRODUCTS) {
    const existing = await m.findOne(Product, { where: { slug: p.slug } });
    if (existing) {
      products[p.slug] = existing;
      continue;
    }
    const product = await m.save(
      m.create(Product, {
        slug: p.slug,
        name: p.name,
        description: p.description,
        basePriceArs: p.price.toFixed(2),
        gender: p.gender,
        isActive: true,
        isFeatured: Boolean(p.featured),
        categoryId: categories[p.category].id,
      }),
    );
    products[p.slug] = product;
    await m.save(
      m.create(ProductImage, {
        url: img(p.photo),
        altText: p.name,
        order: 0,
        productId: product.id,
      }),
    );
    const variants: ProductVariant[] = [];
    for (const color of p.colors) {
      for (const [i, size] of p.sizes.entries()) {
        variants.push(
          m.create(ProductVariant, {
            sku: `DEMO-${initials(p.slug)}-${initials(color)}-${size}`,
            size,
            color,
            colorCode: colorCode.get(color) ?? null,
            priceArs: product.basePriceArs,
            // un talle con poco stock y uno agotado para probar bordes del carrito
            stock:
              i === 0
                ? 1
                : i === p.sizes.length - 1 && color === p.colors[0]
                  ? 0
                  : 12,
            productId: product.id,
          } as Partial<ProductVariant>),
        );
      }
    }
    await m.save(variants);
    created++;
  }
  console.log(
    `Productos: ${created} creados, ${PRODUCTS.length - created} ya existían.`,
  );

  // Promociones: la activa cubre Remeras (2 productos); la pausada cubre Vestidos (2 productos).
  const promos = [
    {
      name: 'Demo · Remeras -20%',
      pct: 20,
      category: 'remeras',
      isActive: true,
    },
    {
      name: 'Demo · Vestidos -15% (pausada)',
      pct: 15,
      category: 'vestidos',
      isActive: false,
    },
  ];
  for (const p of promos) {
    if (await m.findOne(Promotion, { where: { name: p.name } })) continue;
    await m.save(
      m.create(Promotion, {
        name: p.name,
        discountPercentage: p.pct,
        scope: PromotionScope.CATEGORY,
        categoryId: categories[p.category].id,
        isActive: p.isActive,
      }),
    );
  }

  if (!(await m.findOne(Coupon, { where: { code: 'AURA10' } }))) {
    await m.save(
      m.create(Coupon, {
        code: 'AURA10',
        discountType: DiscountType.PERCENTAGE,
        discountValue: '10.00',
        minOrderAmount: '30000.00',
        maxUsages: null,
        maxUsagesPerUser: 1,
        isActive: true,
      }),
    );
  }

  console.log(
    'Seed demo listo. Cupón: AURA10 (10%, mínimo $30.000, 1 uso por usuario).',
  );
  await AppDataSource.destroy();
}

run().catch(async (err) => {
  console.error(
    'Error en seed:demo:',
    err instanceof Error ? err.message : err,
  );
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
  process.exit(1);
});
