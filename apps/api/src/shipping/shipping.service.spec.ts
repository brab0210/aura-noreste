import { BadRequestException } from '@nestjs/common';
import { ShippingService } from './shipping.service';

describe('ShippingService', () => {
  const service = new ShippingService();
  const now = new Date('2026-01-10T12:00:00Z');

  it('cotiza la zona Litoral y NEA para un CP de Misiones', () => {
    const quote = service.quoteDelivery('3300', 50000, 1, now);
    expect(quote.zone).toBe('Litoral y NEA');
    expect(quote.costArs).toBe('3800.00');
    expect(quote.freeShipping).toBe(false);
    expect(quote.estimatedDays).toEqual({ min: 1, max: 3 });
    expect(quote.estimatedDeliveryAt.toISOString()).toBe(
      '2026-01-13T12:00:00.000Z',
    );
  });

  it('acepta CPA con letras y cotiza AMBA', () => {
    const quote = service.quoteDelivery('C1425ABC', 10000, 1, now);
    expect(quote.zone).toBe('AMBA');
    expect(quote.costArs).toBe('4500.00');
  });

  it('usa la zona por defecto fuera de las tablas', () => {
    const quote = service.quoteDelivery('5000', 10000, 1, now);
    expect(quote.zone).toBe('Resto del país');
    expect(quote.costArs).toBe('6200.00');
  });

  it('suma recargo por cada kg adicional sobre el primero', () => {
    // 3 unidades = 1,2 kg → 2 kg redondeados → 1 kg extra
    expect(service.quoteDelivery('3300', 50000, 3, now).costArs).toBe(
      '4500.00',
    );
    // 6 unidades = 2,4 kg → 3 kg → 2 kg extra
    expect(service.quoteDelivery('3300', 50000, 6, now).costArs).toBe(
      '5200.00',
    );
  });

  it('es gratis desde ARS 100.000 de mercadería', () => {
    const quote = service.quoteDelivery('3300', 100000, 2, now);
    expect(quote.costArs).toBe('0.00');
    expect(quote.freeShipping).toBe(true);
    expect(quote.remainingForFreeShippingArs).toBe('0.00');
  });

  it('informa cuánto falta para envío gratis', () => {
    const quote = service.quoteDelivery('3300', 75000.5, 1, now);
    expect(quote.remainingForFreeShippingArs).toBe('24999.50');
  });

  it('rechaza un código postal inválido', () => {
    expect(() => service.quoteDelivery('abc', 1000, 1, now)).toThrow(
      BadRequestException,
    );
  });

  it('encuentra puntos de retiro por id', () => {
    expect(service.findPickupPoint('posadas-centro')?.city).toContain(
      'Posadas',
    );
    expect(service.findPickupPoint('no-existe')).toBeUndefined();
  });
});
