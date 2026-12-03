import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const API_BASE = 'https://api.mercadopago.com';
const TIMEOUT_MS = 10_000;

export interface CreatePreferenceInput {
  /** Se usa como `external_reference` para reconciliar el pago con la orden. */
  orderId: string;
  title: string;
  description: string;
  /** Monto total en ARS con dos decimales. */
  amountArs: string;
  payerEmail: string;
  expiresAt: Date;
  successUrl: string;
  pendingUrl: string;
  failureUrl: string;
}

export interface MercadoPagoPreference {
  id: string;
  init_point: string;
  sandbox_init_point?: string;
}

export interface MercadoPagoPayment {
  id: number;
  status: string;
  status_detail?: string;
  currency_id: string;
  transaction_amount: number;
  external_reference?: string | null;
}

/**
 * Cliente mínimo de la API de Mercado Pago. El access token vive sólo en el
 * entorno del servidor y nunca se registra en logs ni se envía al navegador.
 */
@Injectable()
export class MercadoPagoClient {
  private readonly logger = new Logger(MercadoPagoClient.name);

  constructor(private readonly config: ConfigService) {}

  async createPreference(
    input: CreatePreferenceInput,
  ): Promise<MercadoPagoPreference> {
    const notificationUrl = this.config.get<string>(
      'MERCADOPAGO_NOTIFICATION_URL',
    );
    // auto_return exige back_urls válidas; sólo se activa con HTTPS.
    const autoReturn = input.successUrl.startsWith('https://');

    return this.request<MercadoPagoPreference>(
      'POST',
      '/checkout/preferences',
      {
        items: [
          {
            id: input.orderId,
            title: input.title,
            description: input.description,
            quantity: 1,
            currency_id: 'ARS',
            unit_price: Number(input.amountArs),
          },
        ],
        payer: { email: input.payerEmail },
        external_reference: input.orderId,
        back_urls: {
          success: input.successUrl,
          pending: input.pendingUrl,
          failure: input.failureUrl,
        },
        ...(autoReturn ? { auto_return: 'approved' } : {}),
        ...(notificationUrl ? { notification_url: notificationUrl } : {}),
        expires: true,
        expiration_date_to: input.expiresAt.toISOString(),
        statement_descriptor: 'AURA NORESTE',
      },
    );
  }

  /** Fuente de verdad del estado de un pago: se consulta siempre al proveedor. */
  getPayment(paymentId: string): Promise<MercadoPagoPayment> {
    return this.request<MercadoPagoPayment>(
      'GET',
      `/v1/payments/${encodeURIComponent(paymentId)}`,
    );
  }

  async findPaymentsByReference(
    externalReference: string,
  ): Promise<MercadoPagoPayment[]> {
    const result = await this.request<{ results?: MercadoPagoPayment[] }>(
      'GET',
      `/v1/payments/search?external_reference=${encodeURIComponent(externalReference)}&sort=date_created&criteria=desc`,
    );
    return result.results ?? [];
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const token = this.config.get<string>('MERCADOPAGO_ACCESS_TOKEN');
    if (!token) {
      throw new ServiceUnavailableException(
        'Mercado Pago no está configurado en el servidor',
      );
    }

    let response: Response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.error(
        `Mercado Pago no respondió (${method} ${path.split('?')[0]}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      throw new ServiceUnavailableException(
        'No pudimos comunicarnos con Mercado Pago',
      );
    }

    if (!response.ok) {
      // Se registra el estado y el mensaje del proveedor; nunca el token ni el cuerpo enviado.
      const detail = await response.text().catch(() => '');
      this.logger.error(
        `Mercado Pago respondió ${response.status} (${method} ${path.split('?')[0]}): ${detail.slice(0, 300)}`,
      );
      throw new ServiceUnavailableException(
        'Mercado Pago rechazó la solicitud',
      );
    }
    return (await response.json()) as T;
  }
}
