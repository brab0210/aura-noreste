import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ALERT_TIMEOUT_MS = 5_000;
/** Una misma alerta no se reenvía antes de este intervalo (evita inundar el canal). */
const ALERT_COOLDOWN_MS = 5 * 60_000;

export type AlertEvent =
  | 'reservation-sweep-failed'
  | 'webhook-processing-failed'
  | 'payment-requires-refund';

/**
 * Alertas operativas. Siempre se registran en el log con formato estructurado;
 * si `ALERT_WEBHOOK_URL` está configurada (Slack, Discord o similar compatible con
 * `{ text }`), además se envían ahí. Nunca lanza: una alerta fallida no debe
 * romper el flujo que la disparó.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger('Alert');
  private readonly lastSent = new Map<string, number>();

  constructor(private readonly config: ConfigService) {}

  async notify(
    event: AlertEvent,
    details: Record<string, string | number | boolean | null>,
  ): Promise<void> {
    this.logger.error(JSON.stringify({ alert: event, ...details }));

    const url = this.config.get<string>('ALERT_WEBHOOK_URL')?.trim();
    if (!url) return;

    const key = `${event}:${JSON.stringify(details)}`;
    const now = Date.now();
    if (now - (this.lastSent.get(key) ?? 0) < ALERT_COOLDOWN_MS) return;
    this.lastSent.set(key, now);

    const env = this.config.get<string>('NODE_ENV', 'development');
    const text = `[Aura Noreste · ${env}] ${event}: ${Object.entries(details)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join(' ')}`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, content: text }),
        signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(`El canal de alertas respondió ${response.status}`);
      }
    } catch (err) {
      this.logger.warn(
        `No se pudo enviar la alerta ${event}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
