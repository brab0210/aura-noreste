import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Order } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { InventoryReservation } from './entities/inventory-reservation.entity';
import { Shipment } from './entities/shipment.entity';
import { InventoryService } from './inventory.service';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { ReservationExpiryWorker } from './reservation-expiry.worker';
import { CartModule } from '../cart/cart.module';
import { PromotionsModule } from '../promotions/promotions.module';
import { ShippingModule } from '../shipping/shipping.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      InventoryReservation,
      Shipment,
    ]),
    CartModule,
    PromotionsModule,
    ShippingModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService, InventoryService, ReservationExpiryWorker],
  exports: [OrdersService, InventoryService],
})
export class OrdersModule {}
