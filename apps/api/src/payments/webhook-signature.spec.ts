import { createHmac } from 'crypto';
import { verifyMercadoPagoSignature } from './webhook-signature';

const secret = 'test-secret';

const sign = (manifest: string, key = secret) =>
  createHmac('sha256', key).update(manifest).digest('hex');

describe('verifyMercadoPagoSignature', () => {
  const dataId = '123456';
  const requestId = 'req-abc';
  const ts = '1742505638683';
  const header = `ts=${ts},v1=${sign(`id:${dataId};request-id:${requestId};ts:${ts};`)}`;

  it('acepta una firma válida', () => {
    expect(
      verifyMercadoPagoSignature({
        secret,
        signatureHeader: header,
        requestId,
        dataId,
      }),
    ).toBe(true);
  });

  it('normaliza el data.id alfanumérico a minúsculas', () => {
    const upperId = 'ABC123';
    const h = `ts=${ts},v1=${sign(`id:abc123;request-id:${requestId};ts:${ts};`)}`;
    expect(
      verifyMercadoPagoSignature({
        secret,
        signatureHeader: h,
        requestId,
        dataId: upperId,
      }),
    ).toBe(true);
  });

  it('omite las partes ausentes del manifiesto', () => {
    const h = `ts=${ts},v1=${sign(`ts:${ts};`)}`;
    expect(
      verifyMercadoPagoSignature({
        secret,
        signatureHeader: h,
        requestId: undefined,
        dataId: undefined,
      }),
    ).toBe(true);
  });

  it('rechaza una firma con otro secreto', () => {
    expect(
      verifyMercadoPagoSignature({
        secret: 'otro-secreto',
        signatureHeader: header,
        requestId,
        dataId,
      }),
    ).toBe(false);
  });

  it('rechaza si cambió el id del pago', () => {
    expect(
      verifyMercadoPagoSignature({
        secret,
        signatureHeader: header,
        requestId,
        dataId: '999999',
      }),
    ).toBe(false);
  });

  it('rechaza si cambió el request-id', () => {
    expect(
      verifyMercadoPagoSignature({
        secret,
        signatureHeader: header,
        requestId: 'otro',
        dataId,
      }),
    ).toBe(false);
  });

  it('rechaza headers ausentes o mal formados', () => {
    const base = { secret, requestId, dataId };
    expect(
      verifyMercadoPagoSignature({ ...base, signatureHeader: undefined }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({ ...base, signatureHeader: 'basura' }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({ ...base, signatureHeader: `ts=${ts}` }),
    ).toBe(false);
    expect(
      verifyMercadoPagoSignature({ ...base, signatureHeader: 'v1=abc' }),
    ).toBe(false);
  });

  it('rechaza si el secreto está vacío', () => {
    expect(
      verifyMercadoPagoSignature({
        secret: '',
        signatureHeader: header,
        requestId,
        dataId,
      }),
    ).toBe(false);
  });
});
