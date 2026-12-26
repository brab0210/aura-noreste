import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'crypto';
import {
  DataSource,
  In,
  Repository,
  type EntityManager,
  type FindOptionsRelations,
} from 'typeorm';
import { Cart } from '../cart/entities/cart.entity';
import { CartItem } from '../cart/entities/cart-item.entity';
import { CartService } from '../cart/cart.service';
import { ExchangeRate } from '../catalog/entities/exchange-rate.entity';
import { Product } from '../catalog/entities/product.entity';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Coupon, DiscountType } from '../promotions/entities/coupon.entity';
import { CouponUsage } from '../promotions/entities/coupon-usage.entity';
import { PromotionsService } from '../promotions/promotions.service';
import { PricingService } from '../promotions/pricing.service';
import { ShippingService } from '../shipping/shipping.service';
import type { PickupPoint } from '../shipping/shipping.constants';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';
import { UserRole } from '../users/entities/user.entity';
import { InventoryService } from './inventory.service';
import { fromCents, toCents } from '../common/money';
import {
  DeliveryMethod,
  OrderStatus,
  ReservationStatus,
  ShipmentStatus,
} from './order.enums';
import { InventoryReservation } from './entities/inventory-reservation.entity';
import { OrderItem } from './entities/order-item.entity';
import { Order } from './entities/order.entity';
import { Shipment } from './entities/shipment.entity';
import type { CheckoutDto } from './dto/checkout.dto';

/** Compras pagadas que puede completar cada usuario no admin (tienda demo). */
export const MAX_PURCHASES_PER_USER = 2;

export interface PurchaseQuota {
  limit: number | null;
  used: number;
  remaining: number | null;
}

const ORDER_RELATIONS: FindOptionsRelations<Order> = {
  items: true,
  shipment: true,
};

interface PricedLine {
  variant: ProductVariant;
  product: Product;
  quantity: number;
  unitCents: number;
  imageUrl: string | null;
}

const isUniqueViolation = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  (err as { code?: string }).code === '23505';

@Injectable()
export class OrdersService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Order) private readonly orderRepo: Repository<Order>,
    private readonly cartService: CartService,
    private readonly promotions: PromotionsService,
    private readonly shipping: ShippingService,
    private readonly inventory: InventoryService,
    private readonly pricing: PricingService,
  ) {}

  // ─── Checkout ────────────────────────────────────────────────────────────────

  /**
   * Crea una orden pendiente de pago y reserva el stock en una sola transacción.
   * Precios, descuento, envío y stock se calculan acá; el cliente sólo aporta
   * contacto y entrega. Con `idempotencyKey`, repetir la llamada devuelve la
   * misma orden en lugar de reservar de nuevo.
   */
  async checkout(
    user: AuthUserPayload,
    dto: CheckoutDto,
    idempotencyKey?: string,
  ): Promise<Order> {
    if (idempotencyKey) {
      const existing = await this.findByIdempotencyKey(user.id, idempotencyKey);
      if (existing) return existing;
    }

    const { cart } = await this.cartService.getCart(user.id, null);
    if (!cart.items?.length) {
      throw new BadRequestException('El carrito está vacío');
    }

    let pickupPoint: PickupPoint | undefined;
    if (dto.deliveryMethod === DeliveryMethod.PICKUP) {
      pickupPoint = this.shipping.findPickupPoint(dto.pickupPointId ?? '');
      if (!pickupPoint) {
        throw new BadRequestException('Punto de retiro inexistente');
      }
    } else if (!dto.address) {
      throw new BadRequestException('Falta la dirección de entrega');
    }

    try {
      const orderId = await this.dataSource.transaction((manager) =>
        this.createOrder(manager, user, dto, cart, pickupPoint, idempotencyKey),
      );
      return await this.loadOrder(orderId);
    } catch (err) {
      if (idempotencyKey && isUniqueViolation(err)) {
        const existing = await this.findByIdempotencyKey(
          user.id,
          idempotencyKey,
        );
        if (existing) return existing;
      }
      throw err;
    }
  }

  /** Cupo de compras de prueba. Sólo cuentan las órdenes pagadas. */
  async getPurchaseQuota(user: AuthUserPayload): Promise<PurchaseQuota> {
    const used = await this.orderRepo.count({
      where: { userId: user.id, status: OrderStatus.PAID },
    });
    if (user.role === String(UserRole.ADMIN)) {
      return { limit: null, used, remaining: null };
    }
    return {
      limit: MAX_PURCHASES_PER_USER,
      used,
      remaining: Math.max(0, MAX_PURCHASES_PER_USER - used),
    };
  }

  private async assertPurchaseAllowed(
    manager: EntityManager,
    user: AuthUserPayload,
  ): Promise<void> {
    if (user.role === String(UserRole.ADMIN)) return;
    const paid = await manager.count(Order, {
      where: { userId: user.id, status: OrderStatus.PAID },
    });
    if (paid >= MAX_PURCHASES_PER_USER) {
      throw new ForbiddenException(
        `Ya usaste tus ${MAX_PURCHASES_PER_USER} compras de prueba`,
      );
    }
  }

  private async createOrder(
    manager: EntityManager,
    user: AuthUserPayload,
    dto: CheckoutDto,
    cart: Cart,
    pickupPoint: PickupPoint | undefined,
    idempotencyKey: string | undefined,
  ): Promise<string> {
    await this.assertPurchaseAllowed(manager, user);
    const now = new Date();
    await this.inventory.releaseExpired(manager, now);
    await this.supersedePendingOrders(manager, user.id);

    const lines = await this.priceAndValidateLines(manager, cart, now);

    const subtotalCents = lines.reduce(
      (acc, l) => acc + l.unitCents * l.quantity,
      0,
    );
    const discountCents = await this.couponDiscountCents(
      cart.couponCode,
      user.id,
      subtotalCents,
    );
    const goodsCents = subtotalCents - discountCents;
    const units = lines.reduce((acc, l) => acc + l.quantity, 0);

    let shippingCents = 0;
    let estimatedDeliveryAt: Date | null = null;
    if (dto.deliveryMethod === DeliveryMethod.DELIVERY && dto.address) {
      const quote = this.shipping.quoteDelivery(
        dto.address.postalCode,
        goodsCents / 100,
        units,
        now,
      );
      shippingCents = toCents(quote.costArs);
      estimatedDeliveryAt = quote.estimatedDeliveryAt;
    }

    const rate = await manager.findOne(ExchangeRate, {
      where: { currency: 'USD' },
      order: { fetchedAt: 'DESC' },
    });
    const expiresAt = this.inventory.reservationExpiry(now);

    const order = manager.create(Order, {
      userId: user.id,
      status: OrderStatus.PENDING_PAYMENT,
      deliveryMethod: dto.deliveryMethod,
      subtotalArs: fromCents(subtotalCents),
      discountArs: fromCents(discountCents),
      shippingArs: fromCents(shippingCents),
      totalArs: fromCents(goodsCents + shippingCents),
      couponCode: discountCents > 0 ? cart.couponCode : null,
      contactName: dto.contactName,
      contactPhone: dto.contactPhone,
      contactEmail: dto.contactEmail ?? user.email,
      shippingAddress: dto.address
        ? {
            street: dto.address.street,
            number: dto.address.number,
            apartment: dto.address.apartment ?? null,
            city: dto.address.city,
            province: dto.address.province,
            postalCode: dto.address.postalCode,
          }
        : null,
      pickupPointId: pickupPoint?.id ?? null,
      usdSellRate: rate?.sellRate ?? null,
      usdRateFetchedAt: rate?.fetchedAt ?? null,
      idempotencyKey: idempotencyKey ?? null,
      expiresAt,
      items: lines.map((l) =>
        manager.create(OrderItem, {
          variantId: l.variant.id,
          productName: l.product.name,
          sku: l.variant.sku,
          size: l.variant.size,
          color: l.variant.color,
          imageUrl: l.imageUrl,
          quantity: l.quantity,
          unitPriceArs: fromCents(l.unitCents),
          lineTotalArs: fromCents(l.unitCents * l.quantity),
        }),
      ),
      shipment: manager.create(Shipment, {
        method: dto.deliveryMethod,
        costArs: fromCents(shippingCents),
        estimatedDeliveryAt,
        trackingCode:
          dto.deliveryMethod === DeliveryMethod.DELIVERY
            ? this.generateTrackingCode()
            : null,
        status: ShipmentStatus.PENDING,
      }),
    });
    const saved = await manager.save(order);

    await manager.save(
      lines.map((l) =>
        manager.create(InventoryReservation, {
          orderId: saved.id,
          variantId: l.variant.id,
          quantity: l.quantity,
          status: ReservationStatus.ACTIVE,
          expiresAt,
        }),
      ),
    );
    return saved.id;
  }

  /** Bloquea variantes, valida stock disponible y fija el precio actual del catálogo. */
  private async priceAndValidateLines(
    manager: EntityManager,
    cart: Cart,
    now: Date,
  ): Promise<PricedLine[]> {
    const variantIds = cart.items.map((i) => i.variantId);
    const variants = await this.inventory.lockVariants(manager, variantIds);
    const variantById = new Map(variants.map((v) => [v.id, v]));
    if (variantIds.some((id) => !variantById.has(id))) {
      throw new ConflictException('Algunos productos ya no están disponibles');
    }

    const products = await manager.find(Product, {
      where: { id: In([...new Set(variants.map((v) => v.productId))]) },
      relations: { images: true },
    });
    const productById = new Map(products.map((p) => [p.id, p]));
    const reserved = await this.inventory.reservedByVariant(
      manager,
      variantIds,
      now,
    );
    const promotions = await this.pricing.activePromotions(now);

    const lines: PricedLine[] = [];
    const issues: {
      variantId: string;
      productName: string;
      requested: number;
      available: number;
    }[] = [];

    for (const item of cart.items) {
      const variant = variantById.get(item.variantId)!;
      const product = productById.get(variant.productId);
      if (!product?.isActive) {
        throw new ConflictException(
          'Algunos productos ya no están disponibles',
        );
      }
      const available = variant.stock - (reserved.get(variant.id) ?? 0);
      if (item.quantity > available) {
        issues.push({
          variantId: variant.id,
          productName: product.name,
          requested: item.quantity,
          available: Math.max(0, available),
        });
        continue;
      }
      const image = [...(product.images ?? [])].sort(
        (a, b) => a.order - b.order,
      )[0];
      lines.push({
        variant,
        product,
        quantity: item.quantity,
        unitCents: toCents(
          this.pricing.priceFor(variant, product, promotions).finalPriceArs,
        ),
        imageUrl: image?.url ?? null,
      });
    }

    if (issues.length > 0) {
      throw new ConflictException({
        message: 'Stock insuficiente',
        items: issues,
      });
    }
    return lines;
  }

  /** Revalida el cupón con el subtotal real y calcula el descuento en centavos. */
  private async couponDiscountCents(
    code: string | null,
    userId: string,
    subtotalCents: number,
  ): Promise<number> {
    if (!code) return 0;
    const coupon = await this.promotions.validateCoupon(
      { code },
      userId,
      subtotalCents / 100,
    );
    const raw =
      coupon.discountType === DiscountType.FIXED
        ? toCents(coupon.discountValue)
        : Math.round((subtotalCents * Number(coupon.discountValue)) / 100);
    return Math.min(raw, subtotalCents);
  }

  /** Un usuario tiene a lo sumo una orden pendiente: la anterior libera su reserva. */
  private async supersedePendingOrders(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    const pending = await manager.find(Order, {
      where: { userId, status: OrderStatus.PENDING_PAYMENT },
      select: { id: true },
    });
    if (pending.length === 0) return;
    for (const order of pending) {
      await this.inventory.releaseForOrder(manager, order.id, 'SUPERSEDED');
    }
    await manager.update(
      Order,
      { id: In(pending.map((o) => o.id)) },
      { status: OrderStatus.CANCELLED, cancelReason: 'SUPERSEDED' },
    );
  }

  // ─── Consultas ───────────────────────────────────────────────────────────────

  async listOrders(userId: string): Promise<Order[]> {
    await this.expireOverdue();
    return this.orderRepo.find({
      where: { userId },
      relations: ORDER_RELATIONS,
      order: { createdAt: 'DESC' },
    });
  }

  async getOrder(userId: string, orderId: string): Promise<Order> {
    await this.expireOverdue();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, userId },
      relations: ORDER_RELATIONS,
    });
    if (!order) throw new NotFoundException('Orden no encontrada');
    return order;
  }

  /** Orden por id sin filtrar por usuario. Uso interno (webhooks de pago). */
  findById(orderId: string): Promise<Order | null> {
    return this.orderRepo.findOne({
      where: { id: orderId },
      relations: ORDER_RELATIONS,
    });
  }

  // ─── Transiciones de estado ──────────────────────────────────────────────────

  /** El usuario cancela una orden pendiente de pago y libera su reserva. */
  async cancelOrder(userId: string, orderId: string): Promise<Order> {
    await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId, userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Orden no encontrada');
      if (order.status === OrderStatus.CANCELLED) return; // idempotente
      if (order.status !== OrderStatus.PENDING_PAYMENT) {
        throw new ConflictException(
          'Sólo se puede cancelar una orden pendiente de pago',
        );
      }
      await this.inventory.releaseForOrder(manager, orderId, 'USER_CANCELLED');
      await manager.update(
        Order,
        { id: orderId },
        { status: OrderStatus.CANCELLED, cancelReason: 'USER_CANCELLED' },
      );
    });
    return this.getOrder(userId, orderId);
  }

  /**
   * Convierte la reserva en descuento definitivo de stock y marca la orden como
   * pagada. Idempotente: un webhook repetido no vuelve a descontar. Si la reserva
   * venció, revalida disponibilidad antes de confirmar. Lo invocará el webhook de
   * pagos; no se expone por HTTP.
   */
  async confirmPayment(orderId: string): Promise<Order> {
    await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(Order, {
        where: { id: orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) throw new NotFoundException('Orden no encontrada');
      if (order.status === OrderStatus.PAID) return;
      if (order.status === OrderStatus.CANCELLED) {
        throw new ConflictException('La orden fue cancelada');
      }

      const items = await manager.find(OrderItem, { where: { orderId } });
      const variantIds = items.map((i) => i.variantId);
      const variants = await this.inventory.lockVariants(manager, variantIds);
      const variantById = new Map(variants.map((v) => [v.id, v]));
      const reservedByOthers = await this.inventory.reservedByVariant(
        manager,
        variantIds,
        new Date(),
        orderId,
      );

      for (const item of items) {
        const stock = variantById.get(item.variantId)?.stock ?? 0;
        const available = stock - (reservedByOthers.get(item.variantId) ?? 0);
        if (item.quantity > available) {
          throw new ConflictException(
            'Stock no disponible para confirmar el pago',
          );
        }
      }

      for (const item of items) {
        await manager.decrement(
          ProductVariant,
          { id: item.variantId },
          'stock',
          item.quantity,
        );
      }
      await manager.update(
        InventoryReservation,
        { orderId },
        { status: ReservationStatus.CONSUMED, releaseReason: null },
      );

      await this.recordCouponUsage(manager, order);
      await this.clearPurchasedFromCart(manager, order, variantIds);

      await manager.update(
        Order,
        { id: orderId },
        { status: OrderStatus.PAID, paidAt: new Date(), cancelReason: null },
      );
    });
    return this.loadOrder(orderId);
  }

  /** Libera reservas vencidas. Lo llama el worker periódico y las lecturas de órdenes. */
  expireOverdue(): Promise<string[]> {
    return this.dataSource.transaction((manager) =>
      this.inventory.releaseExpired(manager, new Date()),
    );
  }

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  private async recordCouponUsage(
    manager: EntityManager,
    order: Order,
  ): Promise<void> {
    if (!order.couponCode) return;
    const coupon = await manager.findOne(Coupon, {
      where: { code: order.couponCode },
    });
    if (!coupon) return;
    await manager.save(
      manager.create(CouponUsage, {
        couponId: coupon.id,
        userId: order.userId,
        orderId: order.id,
      }),
    );
    await manager.increment(Coupon, { id: coupon.id }, 'usagesCount', 1);
  }

  /** Quita del carrito sólo lo comprado; lo agregado después queda intacto. */
  private async clearPurchasedFromCart(
    manager: EntityManager,
    order: Order,
    variantIds: string[],
  ): Promise<void> {
    const cart = await manager.findOne(Cart, {
      where: { userId: order.userId },
    });
    if (!cart) return;
    await manager.delete(CartItem, {
      cartId: cart.id,
      variantId: In(variantIds),
    });
    if (cart.couponCode && cart.couponCode === order.couponCode) {
      await manager.update(Cart, { id: cart.id }, { couponCode: null });
    }
  }

  private findByIdempotencyKey(
    userId: string,
    idempotencyKey: string,
  ): Promise<Order | null> {
    return this.orderRepo.findOne({
      where: { userId, idempotencyKey },
      relations: ORDER_RELATIONS,
    });
  }

  private async loadOrder(orderId: string): Promise<Order> {
    return this.orderRepo.findOneOrFail({
      where: { id: orderId },
      relations: ORDER_RELATIONS,
    });
  }

  /** Código de seguimiento ficticio: no corresponde a ningún operador real. */
  private generateTrackingCode(): string {
    return `AN-${randomBytes(5).toString('hex').toUpperCase()}`;
  }
}
