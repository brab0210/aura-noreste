import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { fromCents, toCents } from '../common/money';
import { OrdersService } from '../orders/orders.service';
import { OrderStatus } from '../orders/order.enums';
import type { AuthUserPayload } from '../auth/decorators/current-user.decorator';
import { Payment } from './entities/payment.entity';
import { WebhookEvent } from './entities/webhook-event.entity';
import {
  PaymentStatus,
  WebhookEventStatus,
  mapMercadoPagoStatus,
} from './payments.enums';
import {
  MercadoPagoClient,
  type MercadoPagoPayment,
} from './mercadopago.client';
import { verifyMercadoPagoSignature } from './webhook-signature';
import { AlertsService } from '../observability/alerts.service';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isUniqueViolation = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  (err as { code?: string }).code === '23505';

export interface PreferenceView {
  paymentId: string;
  preferenceId: string;
  /** URL de checkout de Mercado Pago a la que se redirige al comprador. */
  checkoutUrl: string;
  sandboxCheckoutUrl: string | null;
}

export interface WebhookNotification {
  type: string | null;
  action: string | null;
  /** `data.id` de la notificación (ID del pago). */
  dataId: string | null;
  requestId: string | null;
}

export interface PaymentSyncView {
  orderId: string;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus | null;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(WebhookEvent)
    private readonly eventRepo: Repository<WebhookEvent>,
    private readonly orders: OrdersService,
    private readonly mercadoPago: MercadoPagoClient,
    private readonly config: ConfigService,
    private readonly alerts: AlertsService,
  ) {}

  // ─── Preferencia de pago ─────────────────────────────────────────────────────

  /**
   * Crea (o reutiliza) la preferencia de pago de una orden propia pendiente.
   * El monto sale de la orden en el servidor; el cliente sólo indica qué orden.
   */
  async createPreference(
    user: AuthUserPayload,
    orderId: string,
  ): Promise<PreferenceView> {
    const order = await this.orders.getOrder(user.id, orderId);
    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new ConflictException('La orden no está pendiente de pago');
    }
    if (order.expiresAt.getTime() <= Date.now()) {
      throw new ConflictException('La reserva de la orden venció');
    }

    const existing = await this.paymentRepo.findOne({
      where: {
        orderId,
        status: PaymentStatus.PENDING,
        preferenceId: Not(IsNull()),
      },
      order: { createdAt: 'DESC' },
    });
    if (existing?.initPoint && existing.preferenceId) {
      return this.toPreferenceView(existing);
    }

    const units = order.items.reduce((acc, i) => acc + i.quantity, 0);
    const resultUrl = this.returnBaseUrl(order.id);
    const preference = await this.mercadoPago.createPreference({
      orderId: order.id,
      title: `Pedido Aura Noreste #${order.id.slice(0, 8)}`,
      description: `${units} prenda(s)`,
      amountArs: order.totalArs,
      payerEmail: order.contactEmail,
      expiresAt: order.expiresAt,
      successUrl: `${resultUrl}&result=success`,
      pendingUrl: `${resultUrl}&result=pending`,
      failureUrl: `${resultUrl}&result=failure`,
    });

    const payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        orderId: order.id,
        preferenceId: preference.id,
        initPoint: preference.init_point,
        sandboxInitPoint: preference.sandbox_init_point ?? null,
        status: PaymentStatus.PENDING,
        amountArs: order.totalArs,
      }),
    );
    return this.toPreferenceView(payment);
  }

  // ─── Webhook ─────────────────────────────────────────────────────────────────

  /**
   * Valida la firma de la notificación. Con `MERCADOPAGO_WEBHOOK_SECRET` es
   * obligatoria; sin secreto sólo se tolera fuera de producción. En ambos casos el
   * estado del pago se consulta igual a Mercado Pago, así que una notificación
   * falsa no puede aprobar una orden.
   */
  assertValidSignature(input: {
    signatureHeader: string | undefined;
    requestId: string | undefined;
    dataId: string | undefined;
  }): void {
    const secret = this.config.get<string>('MERCADOPAGO_WEBHOOK_SECRET');
    if (!secret) {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new ServiceUnavailableException(
          'Webhook de pagos sin secreto configurado',
        );
      }
      this.logger.warn(
        'MERCADOPAGO_WEBHOOK_SECRET no está configurado: firma sin verificar (sólo desarrollo)',
      );
      return;
    }
    if (!verifyMercadoPagoSignature({ secret, ...input })) {
      throw new UnauthorizedException('Firma inválida');
    }
  }

  /**
   * Procesa una notificación de forma idempotente: un evento ya procesado se
   * ignora y, aun si llegara repetido o desordenado, el estado se toma del
   * proveedor y `confirmPayment` no descuenta stock dos veces.
   */
  async handleWebhook(notification: WebhookNotification): Promise<void> {
    const { type, action, dataId, requestId } = notification;
    const eventKey = (requestId || `${type}:${dataId}:${action}`).slice(0, 160);

    let event = await this.eventRepo.findOne({ where: { eventKey } });
    if (
      event?.status === WebhookEventStatus.PROCESSED ||
      event?.status === WebhookEventStatus.IGNORED
    ) {
      return; // duplicado
    }
    if (!event) {
      try {
        event = await this.eventRepo.save(
          this.eventRepo.create({
            eventKey,
            type,
            action,
            resourceId: dataId,
            status: WebhookEventStatus.RECEIVED,
          }),
        );
      } catch (err) {
        if (isUniqueViolation(err)) return; // otra entrega idéntica en curso
        throw err;
      }
    }

    if (type !== 'payment' || !dataId) {
      await this.finishEvent(event, WebhookEventStatus.IGNORED);
      return;
    }

    try {
      const mpPayment = await this.mercadoPago.getPayment(dataId);
      const outcome = await this.applyPayment(mpPayment);
      await this.finishEvent(
        event,
        outcome === 'processed'
          ? WebhookEventStatus.PROCESSED
          : WebhookEventStatus.IGNORED,
      );
    } catch (err) {
      await this.finishEvent(
        event,
        WebhookEventStatus.FAILED,
        err instanceof Error ? err.message : String(err),
      );
      await this.alerts.notify('webhook-processing-failed', {
        eventKey,
        dataId,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err; // 5xx para que Mercado Pago reintente
    }
  }

  // ─── Confirmación por consulta (sin depender del webhook) ────────────────────

  /**
   * Consulta a Mercado Pago los pagos de la orden y los aplica. Sirve para
   * confirmar al volver del checkout aun si el webhook no llega (p. ej. en local).
   * No confía en los parámetros de la URL de retorno.
   */
  async syncOrderPayment(
    user: AuthUserPayload,
    orderId: string,
  ): Promise<PaymentSyncView> {
    const order = await this.orders.getOrder(user.id, orderId);
    const mpPayments = await this.mercadoPago.findPaymentsByReference(order.id);
    // La búsqueda viene del más nuevo al más viejo: se aplican en orden cronológico.
    for (const mpPayment of [...mpPayments].reverse()) {
      await this.applyPayment(mpPayment);
    }

    const [current, latest] = await Promise.all([
      this.orders.getOrder(user.id, orderId),
      this.paymentRepo.findOne({
        where: { orderId },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return {
      orderId,
      orderStatus: current.status,
      paymentStatus: latest?.status ?? null,
    };
  }

  // ─── Núcleo ──────────────────────────────────────────────────────────────────

  /**
   * Refleja un pago de Mercado Pago en `Payment` y, si está aprobado y coincide
   * con la orden, confirma la venta. Idempotente.
   */
  private async applyPayment(
    mpPayment: MercadoPagoPayment,
    attempt = 0,
  ): Promise<'processed' | 'ignored'> {
    const orderId = mpPayment.external_reference;
    if (!orderId || !UUID_RE.test(orderId)) return 'ignored';
    const order = await this.orders.findById(orderId);
    if (!order) return 'ignored';

    const providerPaymentId = String(mpPayment.id);
    const amountMatches =
      mpPayment.currency_id === 'ARS' &&
      toCents(mpPayment.transaction_amount) === toCents(order.totalArs);

    const payment =
      (await this.paymentRepo.findOne({ where: { providerPaymentId } })) ??
      (await this.paymentRepo.findOne({
        where: { orderId, providerPaymentId: IsNull() },
        order: { createdAt: 'DESC' },
      })) ??
      this.paymentRepo.create({ orderId, amountArs: order.totalArs });

    payment.providerPaymentId = providerPaymentId;
    payment.status = mapMercadoPagoStatus(mpPayment.status);
    payment.statusDetail =
      (mpPayment.status_detail ?? null)?.slice(0, 80) ?? null;
    payment.amountArs = fromCents(toCents(mpPayment.transaction_amount));

    if (!amountMatches) {
      // Un pago que no coincide con la orden jamás confirma la venta.
      payment.statusDetail = 'AMOUNT_MISMATCH';
      payment.requiresRefund = payment.status === PaymentStatus.APPROVED;
      this.logger.error(
        `Pago ${providerPaymentId} no coincide con la orden ${orderId}: requiere revisión`,
      );
      if (payment.requiresRefund) {
        await this.alerts.notify('payment-requires-refund', {
          orderId,
          providerPaymentId,
          reason: 'AMOUNT_MISMATCH',
        });
      }
    }

    try {
      await this.paymentRepo.save(payment);
    } catch (err) {
      // Webhook y sync concurrentes crearon la misma fila: se reintenta una vez.
      if (isUniqueViolation(err) && attempt === 0) {
        return this.applyPayment(mpPayment, 1);
      }
      throw err;
    }

    if (payment.status === PaymentStatus.APPROVED && amountMatches) {
      await this.confirmOrder(payment);
    } else if (
      payment.status === PaymentStatus.REFUNDED ||
      payment.status === PaymentStatus.CHARGED_BACK
    ) {
      this.logger.warn(
        `Pago ${providerPaymentId} de la orden ${orderId} quedó ${payment.status}: revisar la orden manualmente`,
      );
    }
    return 'processed';
  }

  private async confirmOrder(payment: Payment): Promise<void> {
    try {
      await this.orders.confirmPayment(payment.orderId);
    } catch (err) {
      if (
        err instanceof ConflictException ||
        err instanceof NotFoundException
      ) {
        // Pago aprobado pero sin poder concretar la venta (p. ej. sin stock tras vencer la reserva).
        payment.requiresRefund = true;
        await this.paymentRepo.save(payment);
        this.logger.error(
          `Pago ${payment.providerPaymentId} aprobado pero la orden ${payment.orderId} no pudo confirmarse: ${err.message}. Requiere devolución`,
        );
        await this.alerts.notify('payment-requires-refund', {
          orderId: payment.orderId,
          providerPaymentId: payment.providerPaymentId,
          reason: err.message,
        });
        return;
      }
      throw err;
    }
  }

  private async finishEvent(
    event: WebhookEvent,
    status: WebhookEventStatus,
    error?: string,
  ): Promise<void> {
    event.status = status;
    event.error = error?.slice(0, 500) ?? null;
    event.processedAt = new Date();
    await this.eventRepo.save(event);
  }

  private toPreferenceView(payment: Payment): PreferenceView {
    return {
      paymentId: payment.id,
      preferenceId: payment.preferenceId as string,
      checkoutUrl: payment.initPoint as string,
      sandboxCheckoutUrl: payment.sandboxInitPoint,
    };
  }

  /**
   * URL a la que vuelve Mercado Pago. Con `MP_REDIRECT_URL` (URL HTTPS pública de
   * la API) pasa por `/payments/return`; sin ella va directo a la web.
   */
  private returnBaseUrl(orderId: string): string {
    const publicApiUrl = this.config.get<string>('MP_REDIRECT_URL')?.trim();
    return publicApiUrl
      ? `${publicApiUrl.replace(/\/+$/, '')}/api/v1/payments/return?orderId=${orderId}`
      : `${this.frontendUrl()}/checkout/resultado?orderId=${orderId}`;
  }

  /** Página de resultado en la web, donde vive la sesión del comprador. */
  resultPageUrl(orderId: string, result: string | undefined): string {
    const url = `${this.frontendUrl()}/checkout/resultado?orderId=${orderId}`;
    return result && ['success', 'pending', 'failure'].includes(result)
      ? `${url}&result=${result}`
      : url;
  }

  private frontendUrl(): string {
    return this.config
      .get<string>('FRONTEND_URL', 'http://localhost:4200')
      .split(',')[0]
      .trim();
  }
}
