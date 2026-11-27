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

## Flujo de Trabajo (Gitflow)

- `main`: rama de producción y versiones estables validadas.
- `develop`: rama de integración de características.
- `feat/*`, `fix/*`: ramas de trabajo por hito/funcionalidad. Todo cambio se desarrolla en su rama, se valida con tests y build, y se fusiona mediante PR a `develop`. Tras validar `develop`, se hace PR a `main`.

## Estado del proyecto

### Hito 1 — Fundación del monorepo y calidad (Completado)
- **Monorepo estructurado:** `apps/api` (NestJS) y `apps/web` (Angular 19) con scripts unificados en la raíz.
- **Backend base:** NestJS con prefijo `/api/v1`, Swagger en `/docs`, Helmet, CORS, ValidationPipe global, rate limiting (`ThrottlerModule`), TypeORM conectado a PostgreSQL Neon y health check con pruebas unitarias (`GET /api/v1/health`).
- **Frontend base:** Angular 19 standalone configurado con routing, tokens de diseño de la identidad "Selva editorial" (`styles.scss`), demostración interactiva de cotización BNA y layout inicial responsive.
- **Calidad y CI:** Workflows de GitHub Actions en `.github/workflows/ci.yml` ejecutando lint, tests y build para ambas aplicaciones; `.env.example` en la raíz y en `apps/api` documentando las variables requeridas.

### Hito 2 — Datos y catálogo público (Completado)
- **Modelado de entidades TypeORM:** `Category`, `Product`, `ProductVariant`, `ProductImage` y `ExchangeRate` creados con relaciones, tipado e índices correspondientes.
- **Seed en Neon DB:** Script idempotente (`npm run api:seed`) que pobló la base de datos con 4 categorías normalizadas, 52 productos activos, 104 imágenes y más de 300 variantes (talles y colores) junto con la cotización inicial BNA en USD.
- **Endpoints de Catálogo:**
  - `GET /api/v1/catalog/categories`: listado de categorías.
  - `GET /api/v1/catalog/products`: listado de productos con variantes e imágenes (filtro por `?category=slug`).
  - `GET /api/v1/catalog/products/:slug`: detalle de producto.
  - `GET /api/v1/catalog/exchange-rate`: cotización del dólar billete vendedor BNA.
- **Storefront Angular integrado:** Consumo en vivo de categorías, productos y cotización BNA mediante `CatalogService`, selector de categorías reactivo, buscador de prendas, conversión instantánea de precios ARS/USD y grilla visual responsive con imágenes y etiquetas de oferta/descuento.
