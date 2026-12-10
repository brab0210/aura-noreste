# Calidad: evidencia reproducible (Hito 7)

Todo lo que figura acá se reproduce con los comandos indicados. El CI (`.github/workflows/ci.yml`) corre lo mismo en cada PR a `develop` y `main`.

## Resumen

| Capa | Herramienta | Comando (desde la raíz) | Resultado al cierre del hito |
| --- | --- | --- | --- |
| API unit | Jest | `npm run api:test` | 101 tests en verde |
| API integración | Jest + Supertest + Neon `test` | `npm run api:test:int` | 5 suites: auth, permisos, carrito/cupón, checkout/stock/webhook, health. Requiere `DATABASE_URL_TEST` |
| Web unit | Karma + Jasmine | `npm run web:test` (CI: `test:ci`) | 39 tests en verde |
| Web E2E | Playwright (desktop + mobile) | `npm run web:e2e` | 44 tests en verde (22 por dispositivo) |
| Accesibilidad | axe-core (WCAG 2.1 AA) dentro de Playwright | incluido en `web:e2e` | 0 violaciones en 8 pantallas |
| Lint / build | ESLint, `nest build`, `ng build` | `npm run api:lint`, `npm run build` | Sin errores |

## Flujos críticos cubiertos

| Flujo | Integración API (lógica real) | E2E web (interfaz) |
| --- | --- | --- |
| Autenticación | Registro, verificación de un solo uso, login, rotación y revocación del refresh, logout | Ruta protegida y `returnUrl`, error anunciado, token nunca en storage, logout |
| Permisos | 401 sin sesión, 403 cliente, 200 admin, JWT adulterado rechazado, auditoría | Guard de rol (unit) |
| Catálogo | — | Listado, detalle, variante sin stock, 404 |
| Carrito y cupón | Precio del servidor, campos extra rechazados, tope de stock, 6 reglas de cupón, totales en centavos | Alta, cupón inválido/válido, quitar, tope de stock |
| Favoritos | — | Marcar y desmarcar con sesión, optimismo con rollback (unit) |
| Checkout y stock | Reserva, idempotencia, sobreventa, 3 checkouts concurrentes por la última unidad, órdenes ajenas | Retiro hasta pago aprobado, `Idempotency-Key`, sin total del cliente |
| Webhook | Firma inválida, monto distinto (devolución), reintentos y duplicados sin doble descuento, uso de cupón, 5xx para reintento | — |

## Auditoría de accesibilidad

**Automática:** `e2e/a11y.spec.ts` corre axe-core con las reglas WCAG 2.0/2.1 A y AA sobre catálogo, producto, bolsa, login, registro, checkout, favoritos y pedidos, en desktop y en mobile.

**Teclado:** skip link primero en el orden de tabulación, foco al `main` al cambiar de ruta, login completo sólo con teclado y anillo de foco visible.

Hallazgos corregidos en este hito:

| Hallazgo | Criterio WCAG | Corrección |
| --- | --- | --- |
| `<html lang="en">`, `<title>Web</title>` | 3.1.1, 2.4.2 | `lang="es-AR"` y título por ruta (`PageTitleStrategy`) |
| `header`/`nav` dentro de `main`; `main` anidado en el admin | 1.3.1 | Un solo `main#contenido`; el admin usa un contenedor |
| Sin forma de saltar la navegación | 2.4.1 | Skip link "Saltar al contenido" |
| El foco quedaba en el link de la página anterior | 2.4.3 | Al navegar, el foco pasa al `main` |
| Inputs con `outline: none` | 2.4.7 | Foco visible global con `:focus-visible` |
| Errores de formularios no anunciados | 4.1.3 | `role="alert"` en errores y `role="status"` en éxitos (14 avisos) |
| Texto `--color-ink-faint` con contraste 2,8:1 | 1.4.3 | `#616b63`: ≥4,5:1 sobre blanco, canvas y canvas-subtle |
| Link de imagen sin nombre accesible (bolsa, favoritos) | 2.4.4, 4.1.2 | Link duplicado fuera del orden de tabulación y del árbol accesible |
| Animaciones sin respeto por preferencias | 2.3.3 | `prefers-reduced-motion` |

**Pendiente de revisión manual:** lectura con NVDA o VoiceOver del checkout completo y mensajes de validación por campo con `aria-describedby` en los formularios reactivos del admin.

## Responsive

Los 22 E2E corren también en el proyecto `mobile` (Pixel 7, 412×915, táctil). La auditoría axe incluye el layout mobile.

## Lighthouse

No está automatizado en CI, porque necesita la API con datos. Para reproducirlo:

```powershell
npm run api:dev                                   # API con el seed cargado
npm run web:build
npx http-server apps/web/dist/web/browser -p 4200 -s
npx lighthouse http://localhost:4200 --preset=desktop --view
npx lighthouse http://localhost:4200 --form-factor=mobile --view
```

Registrar los puntajes (Performance, Accessibility, Best Practices, SEO) en esta sección al correrlo.

## Dependencias y secretos

- **API (producción):** `npm audit --omit=dev` sin vulnerabilidades. En dev quedan 19 moderadas en la cadena `glob`/`minimatch` de Jest; corregirlas exige `--force` con cambios breaking. El CI bloquea vulnerabilidades *high* de producción.
- **Web (producción): ⚠ requiere decisión.** Angular 19 está fuera de soporte y `npm audit` reporta 4 advisories *high* y 4 *moderate* en `@angular/*` ≤ 19.2.25, con fix recién en Angular 21. Las que aplican al proyecto (no usa SSR, i18n, hidratación ni `HttpTransferCache`) son:
  - bypass de sanitización en *two-way binding* y *host bindings* (XSS);
  - fuga del token XSRF por *parsing* de URL;
  - DoS en `formatDate`.

  El paso de audit de la web en CI es informativo hasta migrar.
- **Secretos:** `.env` está ignorado y sólo existen `.env.example` con placeholders. Los tests de integración usan secretos de test fijos (`test/integration/env.setup.ts`) y nunca leen credenciales reales de Mercado Pago.
