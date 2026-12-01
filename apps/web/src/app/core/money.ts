/** Formato de pesos argentinos para precios canónicos (ARS). */
export function formatArs(value: string | number): string {
  const amount = typeof value === 'number' ? value : Number(value);
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Umbral de envío gratis definido en el roadmap (ARS). */
export const FREE_SHIPPING_THRESHOLD_ARS = 100000;
