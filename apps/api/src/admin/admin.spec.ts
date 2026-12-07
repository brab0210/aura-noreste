import 'reflect-metadata';
jest.mock('@nestjs/passport', () => ({ AuthGuard: () => class {} }));
jest.mock('@nestjs/typeorm', () => ({ InjectRepository: () => () => {} }));
jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));
jest.mock('@nestjs/platform-express', () => ({
  FileInterceptor: () => class {},
}));
jest.mock('@nestjs/swagger', () => ({
  ApiBearerAuth: () => () => {},
  ApiTags: () => () => {},
  PartialType: () => class {},
}));

import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UserRole } from '../users/entities/user.entity';
import { AdminCatalogController } from './admin-catalog.controller';
import { AdminProductsController } from './admin-products.controller';
import { AdminProductsService } from './admin-products.service';
import { AdminPromotionsService } from './admin-promotions.service';
import { slugify } from './admin.utils';
import { detectImageExtension } from './storage.service';

describe('Backoffice', () => {
  it.each([AdminCatalogController, AdminProductsController])(
    '%p exige sesión y rol ADMIN',
    (controller) => {
      expect(Reflect.getMetadata(GUARDS_METADATA, controller)).toEqual([
        JwtAuthGuard,
        RolesGuard,
      ]);
      expect(Reflect.getMetadata(ROLES_KEY, controller)).toEqual([
        UserRole.ADMIN,
      ]);
    },
  );

  it('genera slugs sin acentos', () => {
    expect(slugify(' Camisón Ñandú 2 ')).toBe('camison-nandu-2');
  });

  it('detecta imágenes por contenido y rechaza el resto', () => {
    expect(detectImageExtension(Buffer.from('ffd8ffe0', 'hex'))).toBe('jpg');
    expect(detectImageExtension(Buffer.from('<svg onload=x>'))).toBeNull();
  });

  const productService = (variants: unknown[], reserved = 0) => {
    const manager = {
      findOne: () => Promise.resolve({ id: 'v1', stock: 5 }),
      save: (value: unknown) => Promise.resolve(value),
    };
    return new AdminProductsService(
      { findOne: () => Promise.resolve({ id: 'p1', variants }) } as never,
      {
        manager: {
          transaction: (work: (m: typeof manager) => unknown) => work(manager),
        },
      } as never,
      {} as never,
      {
        reservedByVariant: () => Promise.resolve(new Map([['v1', reserved]])),
      } as never,
      {} as never,
    );
  };

  it('no publica un producto sin variantes', async () => {
    await expect(
      productService([]).update('p1', { isActive: true }),
    ).rejects.toThrow('variante');
  });

  it('no baja el stock por debajo de lo reservado', async () => {
    await expect(
      productService([], 3).updateVariant('v1', { stock: 2 }),
    ).rejects.toThrow('reservadas');
    await expect(
      productService([], 3).updateVariant('v1', { stock: 3 }),
    ).resolves.toMatchObject({ stock: 3 });
  });

  it('rechaza un cupón porcentual mayor a 100', async () => {
    const service = new AdminPromotionsService(
      { create: () => ({}) } as never,
      {} as never,
    );
    await expect(
      service.createCoupon({
        code: 'ABC',
        discountType: 'PERCENTAGE' as never,
        discountValue: '150',
      }),
    ).rejects.toThrow('fuera de rango');
  });
});
