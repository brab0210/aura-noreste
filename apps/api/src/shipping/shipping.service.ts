import { BadRequestException, Injectable } from '@nestjs/common';
import {
  DEFAULT_ZONE,
  EXTRA_KG_COST_ARS,
  FREE_SHIPPING_THRESHOLD_ARS,
  PICKUP_POINTS,
  SHIPPING_ZONES,
  UNIT_WEIGHT_KG,
  type PickupPoint,
  type ShippingZone,
} from './shipping.constants';

export interface DeliveryQuote {
  zone: string;
  /** ARS con dos decimales. "0.00" si aplica envío gratis. */
  costArs: string;
  freeShipping: boolean;
  estimatedDays: { min: number; max: number };
  estimatedDeliveryAt: Date;
  /** Cuánto falta de mercadería para envío gratis (ARS, "0.00" si ya aplica). */
  remainingForFreeShippingArs: string;
}

/** Cotizador de envío simulado. No integra ni representa a ningún operador logístico. */
@Injectable()
export class ShippingService {
  getPickupPoints(): PickupPoint[] {
    return PICKUP_POINTS;
  }

  findPickupPoint(id: string): PickupPoint | undefined {
    return PICKUP_POINTS.find((p) => p.id === id);
  }

  /**
   * @param goodsAmountArs mercadería a cobrar (subtotal menos descuentos)
   * @param units          cantidad total de unidades
   */
  quoteDelivery(
    postalCode: string,
    goodsAmountArs: number,
    units: number,
    now: Date = new Date(),
  ): DeliveryQuote {
    const zone = this.zoneFor(postalCode);
    const freeShipping = goodsAmountArs >= FREE_SHIPPING_THRESHOLD_ARS;

    const weightKg = units * UNIT_WEIGHT_KG;
    const extraKg = Math.max(0, Math.ceil(weightKg) - 1);
    const cost = zone.baseCostArs + extraKg * EXTRA_KG_COST_ARS;

    const estimatedDeliveryAt = new Date(now);
    estimatedDeliveryAt.setUTCDate(
      estimatedDeliveryAt.getUTCDate() + zone.maxDays,
    );

    return {
      zone: zone.name,
      costArs: (freeShipping ? 0 : cost).toFixed(2),
      freeShipping,
      estimatedDays: { min: zone.minDays, max: zone.maxDays },
      estimatedDeliveryAt,
      remainingForFreeShippingArs: Math.max(
        0,
        FREE_SHIPPING_THRESHOLD_ARS - goodsAmountArs,
      ).toFixed(2),
    };
  }

  private zoneFor(postalCode: string): ShippingZone {
    const digits = /\d{4}/.exec(postalCode)?.[0];
    if (!digits) throw new BadRequestException('Código postal inválido');
    const cp = Number(digits);
    return (
      SHIPPING_ZONES.find(
        (z) => cp >= z.fromPostalCode && cp <= z.toPostalCode,
      ) ?? DEFAULT_ZONE
    );
  }
}
