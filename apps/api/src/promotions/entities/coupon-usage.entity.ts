import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('coupon_usages')
export class CouponUsage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'coupon_id' })
  @Index()
  couponId: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index()
  userId: string;

  /** Associated order id once order is placed (null before checkout) */
  @Column({ type: 'uuid', name: 'order_id', nullable: true })
  orderId: string | null;

  @CreateDateColumn({ name: 'used_at', type: 'timestamptz' })
  usedAt: Date;
}
