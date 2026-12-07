import { createHmac, timingSafeEqual } from 'crypto';

export interface SignatureInput {
  secret: string;
  /** Header `x-signature`: "ts=<epoch>,v1=<hmac>". */
  signatureHeader: string | undefined;
  /** Header `x-request-id`. */
  requestId: string | undefined;
  /** Query param `data.id` de la notificación. */
  dataId: string | undefined;
}

/**
 * Verifica la firma de una notificación de Mercado Pago.
 * Manifiesto firmado con HMAC-SHA256: `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`
 * (las partes ausentes se omiten). Comparación en tiempo constante.
 */
export function verifyMercadoPagoSignature(input: SignatureInput): boolean {
  const { secret, signatureHeader, requestId, dataId } = input;
  if (!secret || !signatureHeader) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(',').map((part) => {
      const [key, ...rest] = part.trim().split('=');
      return [key, rest.join('=')];
    }),
  ) as Record<string, string | undefined>;
  const ts = parts['ts'];
  const received = parts['v1'];
  if (!ts || !received) return false;

  let manifest = '';
  // El id alfanumérico va en minúsculas según la documentación del proveedor.
  if (dataId) manifest += `id:${dataId.toLowerCase()};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${ts};`;

  const expected = createHmac('sha256', secret).update(manifest).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
