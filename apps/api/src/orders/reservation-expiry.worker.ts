import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { AlertsService } from '../observability/alerts.service';

const SWEEP_INTERVAL_MS = 60_000;

/**
 * Libera periódicamente las reservas vencidas. No es la única defensa: cada
 * checkout, pago y lectura de órdenes también libera las vencidas.
 */
@Injectable()
export class ReservationExpiryWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReservationExpiryWorker.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly ordersService: OrdersService,
    private readonly alerts: AlertsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async sweep(): Promise<void> {
    try {
      const orderIds = await this.ordersService.expireOverdue();
      if (orderIds.length > 0) {
        this.logger.log(
          `Reservas vencidas liberadas: ${orderIds.length} orden(es)`,
        );
      }
    } catch (err) {
      this.logger.error(
        'Falló la liberación de reservas vencidas',
        err instanceof Error ? err.stack : String(err),
      );
      await this.alerts.notify('reservation-sweep-failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
