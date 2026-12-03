import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Gender } from '../../catalog/entities/product.entity';

export enum PromotionScope {
  /** Todo el catálogo. */
  ALL = 'ALL',
  CATEGORY = 'CATEGORY',
  GENDER = 'GENDER',
  /** Un producto puntual. */
  PRODUCT = 'PRODUCT',
}

/**
 * Descuento porcentual sobre el precio base. El precio de un producto nunca se
 * reescribe: el precio vigente se calcula al mostrarlo y al cobrarlo. Si varias
 * promociones aplican a un producto, no se acumulan: gana la de mayor porcentaje.
 * Sacar una promoción (isActive = false o fecha vencida) devuelve el precio base.
 */
@Entity('promotions')
export class Promotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** Entero entre 1 y 100. */
  @Column({ type: 'int', name: 'discount_percentage' })
  discountPercentage: number;

  @Column({ type: 'enum', enum: PromotionScope })
  scope: PromotionScope;

  /** Obligatorio si scope = CATEGORY. */
  @Column({ type: 'uuid', name: 'category_id', nullable: true })
  categoryId: string | null;

  /** Obligatorio si scope = GENDER. */
  @Column({ type: 'enum', enum: Gender, nullable: true })
  gender: Gender | null;

  /** Obligatorio si scope = PRODUCT. */
  @Column({ type: 'uuid', name: 'product_id', nullable: true })
  productId: string | null;

  @Column({ type: 'timestamptz', name: 'starts_at', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', name: 'ends_at', nullable: true })
  endsAt: Date | null;

  @Index()
  @Column({ type: 'boolean', name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
