# Aura Noreste — API

API REST del e-commerce (NestJS 11+, TypeORM, PostgreSQL en Neon). Prefijo global `/api/v1`; documentación interactiva en `http://localhost:3000/docs` (Swagger).

## Puesta en marcha

```powershell
cd apps/api
copy .env.example .env   # completar con valores propios; nunca commitear .env
npm install
npm run start:dev
```

Desde la raíz del monorepo: `npm run api:dev`.

| Comando | Qué hace |
| --- | --- |
| `npm run start:dev` | API con recarga en `http://localhost:3000/api/v1` |
| `npm test` | Tests unitarios (Jest, sin base de datos) |
| `npm run test:int` | Tests de integración contra la base de test (ver abajo) |
| `npm run lint` | ESLint + Prettier |
| `npm run build` | Compila a `dist/` |
| `npm run seed` | Seed idempotente del catálogo (usa `DATABASE_URL`) |
| `npm run admin:grant -- email` | Da rol `ADMIN` a una cuenta existente |

## Módulos

| Módulo | Responsabilidad |
| --- | --- |
| `auth` | Registro, login, JWT de acceso + refresh rotativo en cookie `httpOnly`, OAuth Google/GitHub, OTP, guards |
| `users` | Perfil (`/users/me`) y direcciones |
| `catalog` | Categorías, productos, variantes, imágenes, cotización BNA |
| `cart`, `wishlist`, `promotions` | Carrito invitado/usuario, favoritos, cupones y promociones. Totales en centavos enteros |
| `orders` | Checkout idempotente, reservas de stock (10 min) y worker de vencimientos |
| `payments` | Mercado Pago: preferencia, retorno, webhook firmado e idempotente |
| `shipping` | Cotizador demo y puntos de retiro |
| `admin` | Backoffice (rol `ADMIN`), auditoría de escrituras, carga de imágenes |
| `observability` | `GET /health`, log de requests con `X-Request-Id` y alertas |

## Tests

### Unitarios (`npm test`)

`src/**/*.spec.ts`. No tocan red ni base: los repositorios y clientes externos se reemplazan por dobles.

### Integración (`npm run test:int`)

`test/integration/*.int-spec.ts`. Levantan la aplicación completa, con la misma configuración que `main.ts` (`src/app.setup.ts`), y la ejercitan por HTTP con Supertest contra **PostgreSQL real**. Mercado Pago se reemplaza por un doble controlado por cada test; las firmas del webhook se generan con el algoritmo real.

| Archivo | Cubre |
| --- | --- |
| `auth.int-spec.ts` | Registro, verificación, login, rotación y revocación del refresh, logout, whitelist de campos |
| `permissions.int-spec.ts` | 401/403 en `/admin/*`, auditoría de escrituras, JWT adulterado |
| `cart-coupon.int-spec.ts` | Precio del servidor, stock, cupones (vigencia, mínimo, usos, fijo/porcentual) |
| `checkout-webhook.int-spec.ts` | Reserva, idempotencia, sobreventa y concurrencia, webhook firmado, pago con monto distinto, reintentos sin doble descuento, uso de cupón, órdenes ajenas |
| `health.int-spec.ts` | Health con DB, `X-Request-Id`, límite de tamaño del cuerpo |

**Base de test (branch de Neon):** cada archivo **borra y recrea el esquema**, así que la base tiene que ser exclusiva para tests.

1. En la consola de Neon, crear un branch `test` desde `main`.
2. Copiar su connection string a `DATABASE_URL_TEST` en `apps/api/.env`.
3. Correr `npm run test:int`.

Si `DATABASE_URL_TEST` falta o coincide con `DATABASE_URL`, la suite se detiene antes de conectarse. En CI, la variable sale del secreto `DATABASE_URL_TEST` del repositorio; sin ese secreto, el job se omite con un aviso.

> `@nestjs/config`, `@nestjs/typeorm`, `@nestjs/jwt` y `@nestjs/passport` se publican como ESM puro. `test/jest-integration.json` los transpila con ts-jest, y `test/integration/typeorm-compat.shim.js` reemplaza el único archivo que usa `import.meta`.

## Seguridad

- `ValidationPipe` global con `whitelist` + `forbidNonWhitelisted`: cualquier campo extra (precio, total, rol) responde 400.
- Texto libre saneado con `@SanitizeText()` (`src/common/sanitize.ts`): quita etiquetas HTML y caracteres de control.
- Cuerpos JSON limitados a 100 KB. Imágenes: 1 archivo de hasta 5 MB, con el tipo detectado por *magic bytes*.
- Rate limiting global (100/min) y más estricto en login, registro, verificación, reset, OTP, refresh, checkout y pagos.
- Auditoría de escrituras admin con claves sensibles redactadas (`password`, `token`, `secret`…).
- Helmet, CORS restringido a `FRONTEND_URL`, cookies `httpOnly`.

## Observabilidad

Ver [docs/OPERACIONES.md](../../docs/OPERACIONES.md): health check, logs con `X-Request-Id`, alertas (`ALERT_WEBHOOK_URL`) y backups de Neon.
