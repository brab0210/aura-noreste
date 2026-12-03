/** Aritmética de dinero en centavos enteros: evita errores de coma flotante. */
export const toCents = (value: string | number): number =>
  Math.round(Number(value) * 100);

export const fromCents = (cents: number): string => (cents / 100).toFixed(2);
