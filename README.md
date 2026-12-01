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

### Hito 3 — Identidad, perfil y seguridad (Completado)
- **Entidades TypeORM:** `User`, `OAuthAccount`, `Address`, `RefreshToken` y `VerificationToken` (verificación de email, reset de contraseña y OTP telefónico).
- **Autenticación y Sesión:**
  - Registro, verificación de email, login local con `bcrypt`, recuperación y restablecimiento de contraseña.
  - Access token JWT breve (15m) y refresh token rotativo persistido en DB y entregado mediante cookie `httpOnly` (`sameSite: 'lax'`).
  - Política de inactividad de 48 horas (`lastActivityAt`): cualquier sesión sin actividad durante más de 48h se revoca automáticamente aunque tenga "Mantener sesión" activo.
  - Estrategias Passport OAuth 2.0 para Google y GitHub con vinculación segura de cuentas y flujo de onboarding.
  - Abstracción `PhoneVerificationProvider` con implementación mock de desarrollo (`POST /api/v1/auth/phone/send-otp` y `verify-otp`).
  - Guards `JwtAuthGuard` y `RolesGuard` (`@Roles(UserRole.ADMIN)`) + pruebas unitarias en `auth.service.spec.ts`.
- **Perfil y Direcciones (`UsersModule`):** Endpoints protegidos `/api/v1/users/me` y CRUD de `/api/v1/users/me/addresses`.
- **Frontend Angular:**
  - `AuthService` con signals y access token exclusivamente en memoria (restauración de sesión vía `provideAppInitializer`).
  - `authInterceptor` con renovación automática tras `401` y `authGuard` / `guestGuard`.
  - Vistas integradas para Login, Registro, Verificación de email, Recuperación/Restablecimiento de contraseña, Callback OAuth y Mi Cuenta (perfil, onboarding, OTP teléfono y direcciones).

### Hito 4 — Wishlist, carrito y promociones (Completado)
- **Entidades TypeORM:** `Cart`, `CartItem`, `Wishlist`, `WishlistItem`, `Coupon` y `CouponUsage`.
- **Carrito:** invitado identificado por cookie `httpOnly` (`cart_token`, 30 días) y usuario autenticado. Al iniciar sesión, `POST /api/v1/cart/merge` fusiona el carrito de invitado limitando cantidades al stock disponible.
- **Precios y totales en servidor:** el precio del ítem es el de la variante (`priceArs`) o, si no tiene, el base del producto. Cada línea guarda `priceSnapshot`. Subtotal, descuento y total se calculan siempre en el backend; el cliente nunca envía precios.
- **Cupones:** validación centralizada en `PromotionsService` (vigencia, usos globales y por usuario, monto mínimo, descuento fijo o porcentual). `POST /api/v1/coupons/validate` valida de forma standalone.
- **Wishlist:** `GET/POST/DELETE /api/v1/wishlist`, sólo para usuarios autenticados; verifica que el producto exista.
- **Guard opcional:** `OptionalJwtAuthGuard` puebla `request.user` cuando hay token y permite continuar como invitado en caso contrario.
- **Frontend Angular:**
  - `CartService` y `WishlistService` con signals; el estado sigue a la sesión (fusión al login, reinicio al salir).
  - Página de producto (`/producto/:slug`) con selección de talle y color, cantidad y alta en bolsa.
  - Mini-carrito en el encabezado y página de bolsa (`/carrito`) con cantidades, eliminación, cupón, resumen y progreso a envío gratis (ARS 100.000).
  - Página de favoritos (`/favoritos`, requiere sesión) y corazón en las tarjetas del catálogo.
- **Pendiente para el Hito 5:** registrar `coupon_usages` al confirmar la compra y habilitar el botón de pago (hoy queda deshabilitado).
- **Pruebas:** API con 14 tests unitarios (Jest) sobre carrito, promociones y wishlist; web con 7 tests (Karma): 4 sobre `CartService` y 3 sobre `AppComponent`.
