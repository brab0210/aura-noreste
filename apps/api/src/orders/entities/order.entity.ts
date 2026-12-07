import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  OneToOne,
  Index,
} from 'typeorm';
import { OrderItem } from './order-item.entity';
import { Shipment } from './shipment.entity';
import { DeliveryMethod, OrderStatus } from '../order.enums';

export interface OrderShippingAddress {
  street: string;
  number: string;
  apartment: string | null;
  city: string;
  province: string;
  postalCode: string;
}

/** Instantánea de compra: totales, contacto y entrega quedan fijos al crear la orden. */
@Entity('orders')
@Index(['userId', 'idempotencyKey'], { unique: true })
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({
    type: 'enum',
    enum: OrderStatus,
    default: OrderStatus.PENDING_PAYMENT,
  })
  status: OrderStatus;

  @Column({ type: 'enum', enum: DeliveryMethod, name: 'delivery_method' })
  deliveryMethod: DeliveryMethod;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'subtotal_ars' })
  subtotalArs: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'discount_ars' })
  discountArs: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'shipping_ars' })
  shippingArs: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'total_ars' })
  totalArs: string;

  @Column({ type: 'varchar', length: 64, name: 'coupon_code', nullable: true })
  couponCode: string | null;

  @Column({ type: 'varchar', length: 160, name: 'contact_name' })
  contactName: string;

  @Column({ type: 'varchar', length: 30, name: 'contact_phone' })
  contactPhone: string;

  @Column({ type: 'varchar', length: 180, name: 'contact_email' })
  contactEmail: string;

  @Column({ type: 'jsonb', name: 'shipping_address', nullable: true })
  shippingAddress: OrderShippingAddress | null;

  @Column({
    type: 'varchar',
    length: 40,
    name: 'pickup_point_id',
    nullable: true,
  })
  pickupPointId: string | null;

  /** Cotización USD informativa vigente al crear la orden (el cobro es en ARS). */
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    name: 'usd_sell_rate',
    nullable: true,
  })
  usdSellRate: string | null;

  @Column({
    type: 'timestamptz',
    name: 'usd_rate_fetched_at',
    nullable: true,
  })
  usdRateFetchedAt: Date | null;

  @Column({
    type: 'varchar',
    length: 80,
    name: 'idempotency_key',
    nullable: true,
  })
  idempotencyKey: string | null;

  /** Vencimiento de la reserva de stock asociada. */
  @Index()
  @Column({ type: 'timestamptz', name: 'expires_at' })
  expiresAt: Date;

  @Column({
    type: 'varchar',
    length: 40,
    name: 'cancel_reason',
    nullable: true,
  })
  cancelReason: string | null;

  @Column({ type: 'timestamptz', name: 'paid_at', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => OrderItem, (item) => item.order, { cascade: true })
  items: OrderItem[];

  @OneToOne(() => Shipment, (shipment) => shipment.order, { cascade: true })
  shipment: Shipment;
}
