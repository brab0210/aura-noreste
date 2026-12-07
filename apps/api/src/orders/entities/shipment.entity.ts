import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { Order } from './order.entity';
import { DeliveryMethod, ShipmentStatus } from '../order.enums';

/** Envío simulado: el tracking es ficticio y no corresponde a ningún operador real. */
@Entity('shipments')
export class Shipment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'order_id', unique: true })
  orderId: string;

  @Column({ type: 'enum', enum: DeliveryMethod })
  method: DeliveryMethod;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'cost_ars' })
  costArs: string;

  @Column({
    type: 'timestamptz',
    name: 'estimated_delivery_at',
    nullable: true,
  })
  estimatedDeliveryAt: Date | null;

  @Column({
    type: 'varchar',
    length: 40,
    name: 'tracking_code',
    nullable: true,
  })
  trackingCode: string | null;

  @Column({
    type: 'enum',
    enum: ShipmentStatus,
    default: ShipmentStatus.PENDING,
  })
  status: ShipmentStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => Order, (order) => order.shipment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;
}
