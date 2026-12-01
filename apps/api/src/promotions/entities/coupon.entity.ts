import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DiscountType {
  FIXED = 'FIXED',
  PERCENTAGE = 'PERCENTAGE',
}

@Entity('coupons')
export class Coupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64, unique: true })
  @Index({ unique: true })
  code: string;

  @Column({ type: 'enum', enum: DiscountType, name: 'discount_type' })
  discountType: DiscountType;

  /** Fixed ARS amount or percentage value (0-100) */
  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'discount_value' })
  discountValue: string;

  /** Minimum cart subtotal (ARS) required to apply this coupon */
  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    name: 'min_order_amount',
    nullable: true,
  })
  minOrderAmount: string | null;

  /** Total max usages across all users (null = unlimited) */
  @Column({ type: 'int', name: 'max_usages', nullable: true })
  maxUsages: number | null;

  @Column({ type: 'int', name: 'usages_count', default: 0 })
  usagesCount: number;

  /** Max usages per individual user (null = unlimited) */
  @Column({ type: 'int', name: 'max_usages_per_user', nullable: true })
  maxUsagesPerUser: number | null;

  @Column({ type: 'timestamptz', name: 'starts_at', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', name: 'expires_at', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
