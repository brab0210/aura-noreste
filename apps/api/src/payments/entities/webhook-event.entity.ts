import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { WebhookEventStatus } from '../payments.enums';

/** Auditoría e idempotencia de notificaciones entrantes. Sin datos sensibles. */
@Entity('webhook_events')
export class WebhookEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 30, default: 'mercadopago' })
  provider: string;

  /** Clave de deduplicación: x-request-id, o tipo+recurso+acción si no viene. */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 160, name: 'event_key' })
  eventKey: string;

  @Column({ type: 'varchar', length: 60, nullable: true })
  type: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  action: string | null;

  @Column({ type: 'varchar', length: 60, name: 'resource_id', nullable: true })
  resourceId: string | null;

  @Column({
    type: 'enum',
    enum: WebhookEventStatus,
    default: WebhookEventStatus.RECEIVED,
  })
  status: WebhookEventStatus;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;

  @Column({ type: 'timestamptz', name: 'processed_at', nullable: true })
  processedAt: Date | null;
}
