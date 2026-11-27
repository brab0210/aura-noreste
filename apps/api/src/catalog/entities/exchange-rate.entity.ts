import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('exchange_rates')
export class ExchangeRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 10, default: 'USD' })
  currency: string;

  @Column({
    name: 'sell_rate',
    type: 'decimal',
    precision: 12,
    scale: 2,
  })
  sellRate: string;

  @Column({
    name: 'buy_rate',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  buyRate: string;

  @Column({ length: 50, default: 'BNA' })
  source: string;

  @Index()
  @CreateDateColumn({ name: 'fetched_at' })
  fetchedAt: Date;
}
