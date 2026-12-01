import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Cart } from './cart.entity';

@Entity('cart_items')
export class CartItem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'cart_id' })
  @Index()
  cartId: string;

  @Column({ type: 'uuid', name: 'variant_id' })
  variantId: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  /**
   * Price snapshot at the moment of adding (ARS, stored as string to avoid float issues)
   */
  @Column({ type: 'decimal', precision: 12, scale: 2, name: 'price_snapshot' })
  priceSnapshot: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => Cart, (cart) => cart.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cart_id' })
  cart: Cart;
}
