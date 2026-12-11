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

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): diagramas y decisiones.
- [Calidad](docs/CALIDAD.md): tests, accesibilidad y dependencias, con evidencia reproducible.
- [Operaciones](docs/OPERACIONES.md): health check, logs, alertas y backups.
- [Guía de demo](docs/DEMO.md).
- [Roadmap](docs/ROADMAP.md).
- READMEs por app: [API](apps/api/README.md) y [Web](apps/web/README.md).

## Flujo de Trabajo (Gitflow)

- `main`: rama de producción y versiones estables validadas.
- `develop`: rama de integración de características.
- `feat/*`, `fix/*`: ramas de trabajo por hito/funcionalidad. Todo cambio se desarrolla en su rama, se valida con tests y build, y se fusiona mediante PR a `develop`. Tras validar `develop`, se hace PR a `main`.

## Estado del proyecto

### Hito 1 — Fundación del monorepo y calidad (Completado)
- **Monorepo estructurado:** `apps/api` (NestJS) y `apps/web` (Angular 19) con scripts unificados en la raíz.
- **Backend base:** NestJS con prefijo `/api/v1`, Swagger en `/docs`, Helmet, CORS, ValidationPipe global, rate limiting (`ThrottlerModule`), TypeORM conectado a PostgreSQL Neon y health check con pruebas unitarias (`GET /api/v1/health`).
- **Frontend base:** Angular 19 standalone configurado con routing, tokens de diseño de la identidad "Selva editorial" (`styles.scss`), demostración interactiva de cotización BNA y layout inicial responsive.
- **Calidad y CI:** Workflows de GitHub Actions en `.github/workflows/ci.yml` ejecutando lint, tests y build para ambas aplicaciones; `apps/api/.env.example` y `apps/web/src/environments/` documentando las variables requeridas.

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
- **Resuelto en el Hito 5:** registro de `coupon_usages` al confirmar la compra y botón de pago habilitado.
- **Pruebas:** API con 14 tests unitarios (Jest) sobre carrito, promociones y wishlist; web con 7 tests (Karma): 4 sobre `CartService` y 3 sobre `AppComponent`.

### Hito 5 — Checkout, entrega, inventario y pago (Completado en local)
- **Entidades TypeORM:** `Order`, `OrderItem`, `InventoryReservation`, `Shipment`, `Payment` y `WebhookEvent`.
- **Órdenes y stock:** `POST /api/v1/checkout` calcula totales en el servidor, es idempotente con el header `Idempotency-Key` y reserva el stock por 10 minutos (`RESERVATION_TTL_MINUTES`). Un worker libera las reservas vencidas. `GET /api/v1/orders`, `GET /api/v1/orders/:id` y `POST /api/v1/orders/:id/cancel`.
- **Promociones:** descuento porcentual por catálogo, categoría, género o producto. No se acumulan: gana el mayor porcentaje.
- **Entrega (demo):** `POST /api/v1/shipping/quotes` cotiza por código postal y peso, con envío gratis desde ARS 100.000. `GET /api/v1/pickup-points` lista los puntos de retiro.
- **Mercado Pago (sandbox):**
  - `POST /api/v1/payments/preferences` crea la preferencia con el monto de la orden.
  - `GET /api/v1/payments/return` recibe el retorno y redirige a la web.
  - `POST /api/v1/orders/:id/payment/sync` confirma el pago consultando al proveedor.
  - `POST /api/v1/payments/webhook` procesa notificaciones firmadas de forma idempotente.
- **Frontend Angular:** checkout por pasos (`/checkout`), resultado del pago (`/checkout/resultado`) y pedidos (`/pedidos`, `/pedidos/:id`) con cuenta regresiva de la reserva y seguimiento demo.
- **Pendiente:** probar webhook con secreto real y pago sin stock; ajustes de despliegue (ver [docs/ROADMAP.md](docs/ROADMAP.md)).

#### Probar un pago en local
Mercado Pago sólo redirige automáticamente a URLs HTTPS, así que hace falta un túnel hacia la **API**:

1. Ejecutar `ngrok http 3000`.
2. En `apps/api/.env`, completar `MERCADOPAGO_ACCESS_TOKEN`, `MP_REDIRECT_URL` (URL del túnel) y `MERCADOPAGO_NOTIFICATION_URL` (URL del túnel + `/api/v1/payments/webhook`).
3. Reiniciar la API y navegar la web por `http://localhost:4200`.
4. Pagar sin sesión iniciada en una cuenta personal de Mercado Pago, con las [tarjetas de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards).

### Hito 6 — Administración de catálogo (Completado)
- **Seguridad:** todos los endpoints `/api/v1/admin/*` exigen sesión y rol `ADMIN`. Cada cambio queda registrado en `admin_audit_logs`.
- **ABM:** productos, variantes, stock, imágenes, categorías, marcas, colores, talles, cupones y promociones, con slug y SKU únicos.
- **Reglas:**
  - Un producto nace en pausa y necesita al menos una variante para publicarse.
  - Eliminar un producto lo archiva.
  - Una variante con pedidos no se borra.
  - El stock no puede ser menor que lo reservado.
- **Sin stock:** el producto no se pausa solo. La variante agotada queda deshabilitada con el aviso "Sin stock"; si se agotan todas, la tarjeta lo indica y el backoffice lo muestra como "Agotado", con su filtro.
- **Pausar y archivar:** pausar oculta el producto de la tienda y lo deja en el listado; archivar lo retira también del listado habitual.
- **Imágenes:** JPG, PNG o WEBP de hasta 5 MB, validadas por contenido y guardadas en `apps/api/uploads` (sólo desarrollo).
- **Frontend Angular:** backoffice en `/admin`, con layout propio, navegación lateral, guard de rol, filtros, paginación, vista previa y confirmación antes de eliminar.
- **Pendiente:** almacenamiento persistente de imágenes (Cloudinary o S3) para producción.

#### Habilitar el backoffice en local
1. Aplicar las migraciones:
   ```powershell
   cd apps/api
   npx typeorm-ts-node-commonjs migration:run -d src/database/data-source.ts
   cd ../..
   ```
2. Dar rol administrador a una cuenta ya registrada:
   ```powershell
   npm run api:admin -- usuario@ejemplo.com
   ```
3. Reiniciar la API y entrar a `http://localhost:4200/admin`.

### Hito 7 — Calidad, accesibilidad y observabilidad (Completado)
- **Tests de integración de la API** (`npm run api:test:int`): la app completa contra PostgreSQL real (branch `test` de Neon, `DATABASE_URL_TEST`). Cubren auth, permisos, stock (incluida la concurrencia), cupones, checkout y webhook firmado e idempotente.
- **E2E de la web** (`npm run web:e2e`): Playwright en desktop y mobile, con la API falsa en memoria. Cubren catálogo, autenticación, favoritos, bolsa y checkout.
- **Accesibilidad:** auditoría axe (WCAG 2.1 AA) sin violaciones en 8 pantallas. Se sumaron skip link, foco al navegar, foco visible, landmarks, títulos por ruta, mensajes anunciados y contraste AA.
- **Hardening:**
  - saneo de texto libre en DTOs y cuerpos limitados a 100 KB;
  - rate limit en verificación, reset, OTP y refresh;
  - auditoría admin con datos sensibles redactados;
  - totales del carrito en centavos (igual que el checkout).
- **Observabilidad:** `GET /api/v1/health` con chequeo de base, log por request con `X-Request-Id` y alertas (`ALERT_WEBHOOK_URL`) ante fallos de webhook, del worker de reservas y pagos que requieren devolución.
- **CI:** suma tests unitarios y E2E de la web, integración de la API (si existe el secreto `DATABASE_URL_TEST`) y `npm audit`.
- **Pendiente:** migrar la web a Angular 21 para cerrar advisories de seguridad de Angular 19 (ver [docs/CALIDAD.md](docs/CALIDAD.md)) y registrar puntajes de Lighthouse.

