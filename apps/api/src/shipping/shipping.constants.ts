/** Envío gratis desde este monto de mercadería (ARS, luego de descuentos). */
export const FREE_SHIPPING_THRESHOLD_ARS = 100000;

/** Peso demo por unidad: el catálogo no registra peso real. */
export const UNIT_WEIGHT_KG = 0.4;

/** Recargo por cada kg adicional sobre el primero. */
export const EXTRA_KG_COST_ARS = 700;

export interface ShippingZone {
  name: string;
  fromPostalCode: number;
  toPostalCode: number;
  baseCostArs: number;
  minDays: number;
  maxDays: number;
}

/** Tabla demo por rango de código postal (4 dígitos). No refleja tarifas de ningún operador. */
export const SHIPPING_ZONES: ShippingZone[] = [
  {
    name: 'AMBA',
    fromPostalCode: 1000,
    toPostalCode: 1999,
    baseCostArs: 4500,
    minDays: 2,
    maxDays: 3,
  },
  {
    name: 'Litoral y NEA',
    fromPostalCode: 3000,
    toPostalCode: 3999,
    baseCostArs: 3800,
    minDays: 1,
    maxDays: 3,
  },
];

export const DEFAULT_ZONE: ShippingZone = {
  name: 'Resto del país',
  fromPostalCode: 0,
  toPostalCode: 9999,
  baseCostArs: 6200,
  minDays: 4,
  maxDays: 7,
};

export interface PickupPoint {
  id: string;
  name: string;
  address: string;
  city: string;
  hours: string;
}

/** Puntos de retiro de demostración. */
export const PICKUP_POINTS: PickupPoint[] = [
  {
    id: 'posadas-centro',
    name: 'Aura Noreste Posadas Centro',
    address: 'Av. Corrientes 1500',
    city: 'Posadas, Misiones',
    hours: 'Lun a Vie 9:00–19:00, Sáb 9:00–13:00',
  },
  {
    id: 'obera-plaza',
    name: 'Aura Noreste Oberá Plaza',
    address: 'Av. Sarmiento 800',
    city: 'Oberá, Misiones',
    hours: 'Lun a Vie 9:00–18:00',
  },
  {
    id: 'eldorado-sur',
    name: 'Aura Noreste Eldorado',
    address: 'Av. San Martín 450',
    city: 'Eldorado, Misiones',
    hours: 'Lun a Sáb 10:00–18:00',
  },
];
