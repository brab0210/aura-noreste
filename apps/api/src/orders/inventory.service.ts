import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { In, LessThan, type EntityManager } from 'typeorm';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { InventoryReservation } from './entities/inventory-reservation.entity';
import { Order } from './entities/order.entity';
import { OrderStatus, ReservationStatus } from './order.enums';

const DEFAULT_TTL_MINUTES = 10;

/**
 * Reservas temporales de stock. Disponibilidad = stock físico − reservas ACTIVE
 * no vencidas. Todos los métodos reciben el `EntityManager` de la transacción
 * en curso para que reserva, orden y stock cambien de forma atómica.
 */
@Injectable()
export class InventoryService {
  constructor(private readonly config: ConfigService) {}

  get ttlMinutes(): number {
    const raw = Number(this.config.get('RESERVATION_TTL_MINUTES'));
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_MINUTES;
  }

  reservationExpiry(now: Date = new Date()): Date {
    return new Date(now.getTime() + this.ttlMinutes * 60_000);
  }

  /**
   * Bloquea las variantes (`FOR UPDATE`) en orden de id para serializar
   * checkouts concurrentes sobre la misma variante sin deadlocks.
   */
  lockVariants(
    manager: EntityManager,
    variantIds: string[],
  ): Promise<ProductVariant[]> {
    return manager.find(ProductVariant, {
      where: { id: In(variantIds) },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
  }

  /** Unidades con reserva vigente por variante, sin contar `excludeOrderId`. */
  async reservedByVariant(
    manager: EntityManager,
    variantIds: string[],
    now: Date,
    excludeOrderId?: string,
  ): Promise<Map<string, number>> {
    const query = manager
      .createQueryBuilder(InventoryReservation, 'r')
      .select('r.variantId', 'variantId')
      .addSelect('SUM(r.quantity)', 'reserved')
      .where('r.variantId IN (:...variantIds)', { variantIds })
      .andWhere('r.status = :status', { status: ReservationStatus.ACTIVE })
      .andWhere('r.expiresAt > :now', { now });
    if (excludeOrderId) {
      query.andWhere('r.orderId != :excludeOrderId', { excludeOrderId });
    }
    const rows = await query
      .groupBy('r.variantId')
      .getRawMany<{ variantId: string; reserved: string }>();
    return new Map(rows.map((row) => [row.variantId, Number(row.reserved)]));
  }

  /**
   * Libera reservas vencidas y marca como EXPIRED sus órdenes pendientes.
   * Se invoca desde el worker y, de forma defensiva, antes de cada operación crítica.
   */
  async releaseExpired(manager: EntityManager, now: Date): Promise<string[]> {
    const expired = await manager.find(InventoryReservation, {
      where: { status: ReservationStatus.ACTIVE, expiresAt: LessThan(now) },
    });
    if (expired.length === 0) return [];

    await manager.update(
      InventoryReservation,
      { id: In(expired.map((r) => r.id)) },
      { status: ReservationStatus.RELEASED, releaseReason: 'EXPIRED' },
    );

    const orderIds = [...new Set(expired.map((r) => r.orderId))];
    await manager.update(
      Order,
      { id: In(orderIds), status: OrderStatus.PENDING_PAYMENT },
      { status: OrderStatus.EXPIRED, cancelReason: 'EXPIRED' },
    );
    return orderIds;
  }

  /** Libera las reservas ACTIVE de una orden. */
  async releaseForOrder(
    manager: EntityManager,
    orderId: string,
    reason: string,
  ): Promise<void> {
    await manager.update(
      InventoryReservation,
      { orderId, status: ReservationStatus.ACTIVE },
      { status: ReservationStatus.RELEASED, releaseReason: reason },
    );
  }
}
