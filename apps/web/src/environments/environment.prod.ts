/**
 * Configuración de producción (Vercel). Reemplaza a environment.ts en
 * `ng build` (ver fileReplacements en angular.json). Sin secretos: todo es
 * público en el bundle.
 */
export const environment = {
  production: true,
  // TODO(Hito 8): reemplazar por la URL real del servicio en Render.
  apiUrl: 'https://aura-noreste-api.onrender.com/api/v1',
};
