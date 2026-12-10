# Aura Noreste — Web

Storefront y backoffice en Angular 19 (componentes standalone y signals). Identidad visual **Selva editorial**: los tokens viven en `src/styles.scss`.

## Puesta en marcha

```powershell
cd apps/web
npm install
npm start          # http://localhost:4200 (necesita la API en :3000)
```

La URL de la API está centralizada en `src/app/core/api-base.ts`.

| Comando | Qué hace |
| --- | --- |
| `npm start` | Servidor de desarrollo |
| `npm run build` | Build de producción en `dist/web` |
| `npm test` | Unit tests (Karma, modo watch) |
| `npm run test:ci` | Unit tests una vez, en Chrome headless |
| `npm run e2e` | E2E + accesibilidad con Playwright (desktop y mobile) |
| `npm run e2e:ui` | Lo mismo, con la UI interactiva de Playwright |

## Tests

**Unitarios** (`src/**/*.spec.ts`): servicios (`AuthService`, `CartService`, `WishlistService`, `CheckoutService`), `authInterceptor` (Bearer, refresh ante 401, cierre de sesión), guards, protección contra *open redirect* y componentes (`LoginComponent`, `AppComponent`).

**E2E** (`e2e/*.spec.ts`): Playwright levanta `ng serve` y reemplaza la API por una **API falsa en memoria** (`e2e/mock-api.ts`) que cumple los mismos contratos. Así los E2E prueban la interfaz de punta a punta sin base de datos, credenciales ni Mercado Pago. La lógica de negocio real la cubren los tests de integración de la API.

| Spec | Flujo |
| --- | --- |
| `catalog.spec.ts` | Listado, detalle, variante sin stock, producto inexistente |
| `auth.spec.ts` | Ruta protegida con vuelta a `returnUrl`, error de credenciales, token nunca en storage, logout |
| `cart-wishlist.spec.ts` | Alta en bolsa, cupón inválido/válido, eliminar, tope de stock, favoritos |
| `checkout.spec.ts` | Retiro en sucursal hasta pago aprobado (`Idempotency-Key`, sin total del cliente), validación |
| `a11y.spec.ts` | axe-core (WCAG 2.1 AA) en 8 pantallas, skip link, foco al navegar, login sólo con teclado |

Se ejecutan en dos proyectos: `desktop` (Chrome) y `mobile` (Pixel 7).

## Accesibilidad

- `lang="es-AR"`, título por ruta (`PageTitleStrategy`) y landmarks correctos (`header`, `nav` y un solo `main`).
- Skip link "Saltar al contenido"; al cambiar de ruta, el foco pasa al `main`.
- Foco visible global (`:focus-visible`) y `prefers-reduced-motion` respetado.
- Mensajes de error con `role="alert"` y de éxito con `role="status"`.
- Paleta verificada con contraste AA (`--color-ink-faint` se oscureció a `#616b63`).

Detalle y evidencia en [docs/CALIDAD.md](../../docs/CALIDAD.md).
