export type FieldType = 'text' | 'textarea' | 'number' | 'color' | 'datetime' | 'checkbox' | 'select';

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** Vacío se envía como `null` (si no, se omite). */
  nullable?: boolean;
  options?: { value: string; label: string }[];
  /** Opciones que se cargan de la API. */
  source?: 'categories' | 'products';
  showWhen?: { key: string; value: string };
  /** Se muestra como columna en el listado. */
  column?: boolean;
}

export interface Resource {
  path: string;
  title: string;
  singular: string;
  fields: Field[];
}

const NAME: Field = { key: 'name', label: 'Nombre', type: 'text', required: true, column: true };
const ACTIVE: Field = { key: 'isActive', label: 'Activo', type: 'checkbox', column: true };

export const RESOURCES: Record<string, Resource> = {
  categorias: {
    path: 'categories',
    title: 'Categorías',
    singular: 'categoría',
    fields: [
      NAME,
      { key: 'slug', label: 'Slug (opcional)', type: 'text', column: true },
      { key: 'description', label: 'Descripción', type: 'textarea' },
    ],
  },
  marcas: { path: 'brands', title: 'Marcas', singular: 'marca', fields: [NAME] },
  colores: {
    path: 'colors',
    title: 'Colores',
    singular: 'color',
    fields: [NAME, { key: 'code', label: 'Código', type: 'color', column: true }],
  },
  talles: {
    path: 'sizes',
    title: 'Talles',
    singular: 'talle',
    fields: [NAME, { key: 'sortOrder', label: 'Orden', type: 'number', column: true }],
  },
  cupones: {
    path: 'coupons',
    title: 'Cupones',
    singular: 'cupón',
    fields: [
      { key: 'code', label: 'Código (mayúsculas)', type: 'text', required: true, column: true },
      {
        key: 'discountType',
        label: 'Tipo',
        type: 'select',
        required: true,
        column: true,
        options: [
          { value: 'PERCENTAGE', label: 'Porcentaje' },
          { value: 'FIXED', label: 'Monto fijo (ARS)' },
        ],
      },
      { key: 'discountValue', label: 'Valor', type: 'text', required: true, column: true },
      { key: 'minOrderAmount', label: 'Compra mínima (ARS)', type: 'text', nullable: true },
      { key: 'maxUsages', label: 'Usos totales', type: 'number', nullable: true },
      { key: 'maxUsagesPerUser', label: 'Usos por usuario', type: 'number', nullable: true },
      { key: 'startsAt', label: 'Desde', type: 'datetime', nullable: true },
      { key: 'expiresAt', label: 'Hasta', type: 'datetime', nullable: true },
      ACTIVE,
    ],
  },
  promociones: {
    path: 'promotions',
    title: 'Promociones',
    singular: 'promoción',
    fields: [
      NAME,
      { key: 'discountPercentage', label: 'Descuento (%)', type: 'number', required: true, column: true },
      {
        key: 'scope',
        label: 'Aplica a',
        type: 'select',
        required: true,
        column: true,
        options: [
          { value: 'ALL', label: 'Todo el catálogo' },
          { value: 'CATEGORY', label: 'Una categoría' },
          { value: 'GENDER', label: 'Un género' },
          { value: 'PRODUCT', label: 'Un producto' },
        ],
      },
      { key: 'categoryId', label: 'Categoría', type: 'select', source: 'categories', nullable: true, showWhen: { key: 'scope', value: 'CATEGORY' } },
      {
        key: 'gender',
        label: 'Género',
        type: 'select',
        nullable: true,
        showWhen: { key: 'scope', value: 'GENDER' },
        options: [
          { value: 'WOMEN', label: 'Mujer' },
          { value: 'MEN', label: 'Hombre' },
          { value: 'UNISEX', label: 'Unisex' },
        ],
      },
      { key: 'productId', label: 'Producto (últimos 100)', type: 'select', source: 'products', nullable: true, showWhen: { key: 'scope', value: 'PRODUCT' } },
      { key: 'startsAt', label: 'Desde', type: 'datetime', nullable: true },
      { key: 'endsAt', label: 'Hasta', type: 'datetime', nullable: true },
      ACTIVE,
    ],
  },
};
