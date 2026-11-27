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

## Estado actual

Se completó el Hito 1: estructura del monorepo, Angular, NestJS, TypeORM, configuración por entorno, CORS, validación, rate limiting, Swagger y shell visual inicial. El roadmap funcional completo está en [docs/ROADMAP.md](docs/ROADMAP.md).
