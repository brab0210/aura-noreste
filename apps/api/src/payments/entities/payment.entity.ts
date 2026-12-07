import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { PaymentStatus } from '../payments.enums';

/**
 * Intento de pago de una orden. Guarda sólo lo mínimo necesario del proveedor:
 * nunca datos de tarjeta ni la respuesta completa de Mercado Pago.
 */
@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'order_id' })
  orderId: string;

  @Column({ type: 'varchar', length: 30, default: 'mercadopago' })
  provider: string;

  @Column({
    type: 'varchar',
    length: 80,
    name: 'preference_id',
    nullable: true,
  })
  preferenceId: string | null;

  @Column({ type: 'text', name: 'init_point', nullable: true })
  initPoint: string | null;

  @Column({ type: 'text', name: 'sandbox_init_point', nullable: true })
  sandboxInitPoint: string | null;

  /** ID del pago en Mercado Pago, una vez que el comprador pagó o intentó pagar. */
  @Index({ unique: true })
  @Column({
    type: 'varchar',
    length: 40,
    name: 'provider_payment_id',
    nullable: true,
  })
  providerPaymentId: string | null;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Column({
    type: 'varchar',
    length: 80,
    name: 'status_detail',
    nullable: true,
  })
  statusDetail: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'amount_ars' })
  amountArs: string;

  /** Pago aprobado que no pudo convertirse en venta (p. ej. sin stock): requiere devolución manual. */
  @Column({ type: 'boolean', name: 'requires_refund', default: false })
  requiresRefund: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
