jest.mock('@nestjs/config', () => ({ ConfigService: class {} }));

import { AlertsService } from './alerts.service';

function setup(env: Record<string, string> = {}) {
  const config = { get: jest.fn((k: string, d?: string) => env[k] ?? d) };
  return new AlertsService(config as never);
}

describe('AlertsService', () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as never;
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('sin ALERT_WEBHOOK_URL sólo registra en el log', async () => {
    await setup().notify('webhook-processing-failed', { dataId: '1' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('con URL envía la alerta y no repite la misma dentro del cooldown', async () => {
    const alerts = setup({ ALERT_WEBHOOK_URL: 'https://hooks.test/x' });
    await alerts.notify('payment-requires-refund', { orderId: 'o1' });
    await alerts.notify('payment-requires-refund', { orderId: 'o1' });
    await alerts.notify('payment-requires-refund', { orderId: 'o2' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as [string, { body: string }])[1].body,
    ) as { text: string };
    expect(body.text).toContain('payment-requires-refund');
    expect(body.text).toContain('orderId=o1');
  });

  it('nunca lanza aunque el canal falle', async () => {
    fetchMock.mockRejectedValue(new Error('red caída'));
    const alerts = setup({ ALERT_WEBHOOK_URL: 'https://hooks.test/x' });
    await expect(
      alerts.notify('reservation-sweep-failed', { error: 'x' }),
    ).resolves.toBeUndefined();
  });
});
