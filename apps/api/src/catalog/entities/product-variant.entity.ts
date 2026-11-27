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
import { Product } from './product.entity';

@Entity('product_variants')
export class ProductVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ length: 50 })
  sku: string;

  @Column({ length: 50 })
  size: string; // Ej: XS, S, M, L, XL, etc.

  @Column({ length: 50 })
  color: string; // Ej: 'Verde Yerba', 'Arena', 'Carbón'

  @Column({ name: 'color_code', length: 10, nullable: true })
  colorCode: string; // Ej: '#526451'

  @Column({
    name: 'price_ars',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  priceArs: string; // En caso de que difiera del base_price_ars

  @Column({ type: 'int', default: 0 })
  stock: number;

  @Column({ name: 'product_id' })
  productId: string;

  @ManyToOne(() => Product, (product) => product.variants, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
