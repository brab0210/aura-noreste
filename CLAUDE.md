# CLAUDE.md — Aura Noreste

E-commerce de indumentaria de catálogo único (proyecto de portfolio). Identidad visual: **Selva editorial**. Monorepo con API y web independientes.

## Reglas de trabajo (obligatorias)

- **Idioma:** respuestas, commits, PRs y docs en español rioplatense (voseo). Código, identificadores y mensajes de API en inglés.
- **No avanzar de hito sin aprobación.** Antes de implementar un hito nuevo, confirmar con el usuario. Trabajar sólo en el alcance pedido.
- **Ahorro de tokens:** respuestas breves, sin resúmenes repetidos, sin releer archivos ya leídos en la conversación. Usar Grep/Glob antes que leer archivos enteros.
- **Antes de tocar código:** leer `docs/ROADMAP.md` (hito actual, criterios de salida) y el README del área afectada.
- **Secretos:** nunca escribir credenciales, tokens ni `DATABASE_URL` reales en código, docs, commits o chat. Sólo `.env.example` con placeholders. `.env` está ignorado.
- **Git:** no commitear ni pushear sin pedido explícito. Nunca `--no-verify` ni force push a `main` o `develop`.
- Todo secreto (`JWT_*`, `MERCADOPAGO_*`, etc.) debe fallar el arranque en `production` si falta; nunca un valor de fallback hardcodeado en código, ni siquiera "sólo para dev".
- Los logs de servidor nunca incluyen tokens, códigos OTP ni contraseñas en texto plano, en ningún entorno.
- **Flujo de ramas:**
  1. Trabajo en `feat/*` / `fix/*` / `chore/*`, creada desde `develop`.
  2. PR a `develop`. Validar con tests, lint y build.
  3. Tras borrar la rama de feature, `develop` se mantiene.
  4. Si `develop` pasa las pruebas, PR de `develop` a `main`.
- **Diagnóstico:** si algo falla, reportar la causa y lo verificado; no declarar “listo” sin build/tests corridos.

## Stack

| Área | Tecnología |
| --- | --- |
| API (`apps/api`) | NestJS 11 (`@nestjs/config` y `@nestjs/typeorm` v12, ESM), TypeScript, TypeORM 1.x, PostgreSQL (Neon), Passport JWT/Google/GitHub, bcrypt, class-validator, Swagger, Helmet, Throttler |
| Web (`apps/web`) | Angular 19 standalone, signals, SCSS con tokens CSS, Karma/Jasmine |
| Base de datos | PostgreSQL administrado (Neon). Migraciones y seed idempotente |
| CI | `.github/workflows/ci.yml` (lint, test, build) |
| Despliegue previsto | Web en Vercel, API en Render |

## Comandos (desde la raíz)

```powershell
npm run api:dev      # API en http://localhost:3000/api/v1, Swagger en /docs
npm run web:dev      # Angular en http://localhost:4200
npm run api:test     # Jest (unit)
npm run api:test:int # integración contra DATABASE_URL_TEST (branch Neon `test`, se borra)
npm run api:lint
npm run api:build
npm run web:test     # Karma
npm run web:e2e      # Playwright (desktop + mobile) + axe; API mockeada
npm run web:build
npm run api:seed     # seed idempotente (requiere DATABASE_URL)
```

Tests: API unit `apps/api/src/**/*.spec.ts`; API integración `apps/api/test/integration/*.int-spec.ts`; web unit `apps/web/src/**/*.spec.ts`; web E2E `apps/web/e2e/`.

## Estructura relevante

```text
apps/api/src/
  app.module.ts        # módulos registrados
  auth/                # JWT, refresh rotativo, OAuth, OTP, guards (JwtAuthGuard, RolesGuard)
  users/               # /users/me y direcciones
  catalog/             # categorías, productos, variantes, imágenes, BNA
  cart/ promotions/ wishlist/   # Hito 4
  database/            # config TypeORM y seed
apps/web/src/app/      # standalone components, services con signals, guards, interceptor
docs/ROADMAP.md        # plan por hitos (fuente de verdad del alcance)
README_REINGENIERIA.md # decisiones de producto y datos (referencia)
```

## Estado actual

- Hitos 1 a 6: completados e integrados en `develop`.
- Hito 7 (calidad, a11y, observabilidad): completado en `feat/hito-7-calidad`, pendiente de PR a `develop`.
- Pendientes para pulir (webhook, falta de stock, producción, carrito): ver `docs/ROADMAP.md`.

## Convenciones

### Backend (NestJS)

- Un módulo por dominio: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, `entities/`.
- Prefijo global `/api/v1`. Documentar endpoints con decoradores Swagger.
- DTOs con class-validator; `ValidationPipe` global. Nunca devolver hashes, refresh tokens ni datos del proveedor de pago.
- Precios en `DECIMAL(12,2)`, manejados como string/decimal, nunca `float`. Precio canónico en **ARS**; USD sólo informativo.
- Totales, descuentos y stock se calculan siempre en servidor. Nunca confiar en precio o total enviados por el cliente.
- Operaciones de stock y pagos en transacción e idempotentes.
- Proteger rutas admin con `@Roles(UserRole.ADMIN)` + `RolesGuard`.
- Tests: servicios críticos con unit tests; auth, stock, cupones y checkout con integración.

### Frontend (Angular)

- Standalone components, rutas lazy por feature. Lógica en servicios con signals.
- Access token sólo en memoria. Nunca `localStorage` para tokens.
- Interceptor HTTP para auth; guards `authGuard`, `guestGuard` y de rol para admin.
- Estilos con tokens de `styles.scss` (paleta Selva editorial). No hardcodear colores.
- Mobile-first, contraste AA, foco de teclado, estados de carga/error/vacío diseñados.

## Skills recomendadas

- Revisión y limpieza: `/code-review`, `/simplify`, `/security-review`.
- Ejecución real: `/run` para verificar que la app levanta y el flujo funciona.
- Entrega: `/ship` (PR) y `/steward` (vigilar CI y reviews). Sólo las invoca el usuario.
- Ahorro de tokens: ver sección siguiente.
- Gráficos del backoffice: `dataviz` (sólo cuando se implemente el panel admin).

## Tokens

- **Skill en prueba:** caveman (compresión de salida). Instalación: `claude plugin marketplace add JuliusBrussee/caveman` y luego `claude plugin install caveman@caveman`.
- Evaluar su impacto real con `/caveman-stats` antes de decidir si se mantiene.
- `caveman-compress` (reescribe archivos de memoria como este CLAUDE.md) no se usa sin revisión manual.
