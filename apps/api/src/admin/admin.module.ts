import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Brand } from '../catalog/entities/brand.entity';
import { Category } from '../catalog/entities/category.entity';
import { Color } from '../catalog/entities/color.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Product } from '../catalog/entities/product.entity';
import { Size } from '../catalog/entities/size.entity';
import { Coupon } from '../promotions/entities/coupon.entity';
import { Promotion } from '../promotions/entities/promotion.entity';
import { AdminAuditLog } from './audit-log.entity';
import { AdminCatalogService } from './admin-catalog.service';
import { AdminProductsService } from './admin-products.service';
import { AdminPromotionsService } from './admin-promotions.service';
import { AuditInterceptor } from './audit.interceptor';
import { StorageService } from './storage.service';
import { AdminCatalogController } from './admin-catalog.controller';
import { AdminProductsController } from './admin-products.controller';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Brand,
      Category,
      Color,
      ProductImage,
      ProductVariant,
      Product,
      Size,
      Coupon,
      Promotion,
      AdminAuditLog,
    ]),
    OrdersModule,
  ],
  controllers: [AdminCatalogController, AdminProductsController],
  providers: [
    AdminCatalogService,
    AdminProductsService,
    AdminPromotionsService,
    AuditInterceptor,
    StorageService,
  ],
})
export class AdminModule {}
