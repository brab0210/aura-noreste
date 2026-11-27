# Aura Noreste

E-commerce de indumentaria de catálogo único, desarrollado como proyecto de portfolio. La identidad visual elegida es **Selva editorial**: cálida, contemporánea y conectada sutilmente con el nordeste argentino.

## Aplicaciones

- `apps/web`: Angular, storefront y administración.
- `apps/api`: NestJS, TypeORM y PostgreSQL.

## Arranque local

```powershell
npm run api:dev
npm run web:dev
```

La API se expone en `http://localhost:3000/api/v1` y Swagger en `http://localhost:3000/docs`.

## Estado del proyecto

### Hito 1 — Fundación del monorepo y calidad (Completado)
- **Monorepo estructurado:** `apps/api` (NestJS) y `apps/web` (Angular 19) con scripts unificados en la raíz.
- **Backend base:** NestJS con prefijo `/api/v1`, Swagger en `/docs`, Helmet, CORS, ValidationPipe global, rate limiting (`ThrottlerModule`), TypeORM conectado a PostgreSQL Neon y health check con pruebas unitarias (`GET /api/v1/health`).
- **Frontend base:** Angular 19 standalone configurado con routing, tokens de diseño de la identidad "Selva editorial" (`styles.scss`), demostración interactiva de cotización BNA y layout inicial responsive.
- **Calidad y CI:** Workflows de GitHub Actions en `.github/workflows/ci.yml` ejecutando lint, tests y build para ambas aplicaciones; `.env.example` en la raíz y en `apps/api` documentando las variables requeridas.

### Hito 2 — Datos y catálogo público (En progreso)
- Modelado de entidades TypeORM: `Category`, `Brand`, `Product`, `ProductVariant`, `ProductImage`, `Color`, `Size`.
- Migraciones e integración con Neon DB.
- Seed de catálogo con 50+ productos iniciales.
- Endpoints del catálogo y cliente frontend para navegación.
