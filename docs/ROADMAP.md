# Fashion Sale — Plan de reingeniería

Este documento define el plan para evolucionar Fashion Sale desde una aplicación monolítica Express + EJS a una solución desacoplada, preparada para portfolio: API REST en NestJS y SPA en Angular.

> Estado: Hito 1 iniciado. Se generaron Angular/NestJS, se configuró TypeORM como ORM, y se implementó el shell visual inicial de la dirección **Selva editorial**. El siguiente trabajo funcional es Hito 2: datos y catálogo público.

## 1. Punto de partida relevado

El proyecto actual usa Express 4, EJS, JavaScript, CSS, Sequelize 6 y MariaDB/MySQL. El patrón es MVC renderizado del lado del servidor.

Funcionalidades existentes comprobadas:

- Catálogo, detalle, búsqueda y filtro de productos por categoría.
- ABM de productos con imágenes, talles, stock, precio, oferta y descuento.
- Registro, inicio/cierre de sesión basado en `express-session`, perfil y avatar.
- Roles implícitos mediante `isAdmin` e imágenes subidas al sistema de archivos local.
- Endpoints REST de lectura para usuarios y productos.

Modelo actual: `user`, `product`, `size`, `product_sizes`, `images` e `imagesproduct`. Hay datos de ejemplo en `scripts_db/fs_db.sql`.

Brechas que deberá resolver la nueva versión:

- El carrito es sólo una pantalla: no hay `cart`, `cart_item`, órdenes ni transacciones de pago.
- No hay autenticación stateless con JWT, recuperación/verificación de correo, OAuth ni refresh tokens.
- El rol administrador no se valida de forma consistente en las rutas de administración.
- No hay pruebas automatizadas, documentación API, migraciones reproducibles, configuración por entorno ni pipeline de despliegue.
- Las credenciales de base de datos están versionadas en `src/database/config/config.json`; deberán salir del repositorio.

## 2. Objetivo y alcance acordado

Construir un e-commerce de indumentaria de catálogo único, responsive, visualmente cuidado y demostrable en portfolio. Es una V1 funcional completa, no un MVP reducido. Tendrá:

- catálogo público, búsqueda, filtros, detalle, variantes/talles y stock;
- registro e inicio de sesión por email/contraseña;
- OAuth 2.0 con Google y GitHub;
- carrito de invitado que se conserva y fusiona al iniciar sesión;
- checkout y pago mediante Mercado Pago en modo sandbox/desarrollador;
- órdenes, reserva temporal de stock, estados de pago y manejo de notificaciones webhooks;
- precios canónicos en ARS y visualización informativa en USD con cotización diaria registrada;
- opciones de envío y retiro; simulador de cotización/rastreo inspirado en operadores logísticos;
- backoffice protegido para administrar catálogo e inventario;
- API documentada, pruebas y despliegue separado.

La entrega final debe permitir explorar, autenticarse, cargar y administrar al menos 50 productos de demostración, agregar variantes al carrito, obtener opciones de entrega, pagar en sandbox y consultar pedidos. Se priorizará completar verticalmente cada flujo antes de sumar mejoras no acordadas.

## 3. Arquitectura objetivo

```text
fashion-sale/
├── backend/                 # NestJS + TypeScript
│   ├── src/
│   │   ├── auth/            # local JWT, refresh, Google y GitHub
│   │   ├── users/
│   │   ├── catalog/         # products, categories, variants, media
│   │   ├── cart/
│   │   ├── orders/
│   │   ├── payments/        # Mercado Pago + webhook
│   │   ├── uploads/         # interfaz de almacenamiento
│   │   └── common/          # guards, DTOs, filters, config
│   ├── prisma/              # schema, migraciones y seed para PostgreSQL
│   └── test/
├── frontend/                # Angular + TypeScript
│   └── src/app/
│       ├── core/            # auth, HTTP interceptor, guards, layout
│       ├── shared/          # componentes UI reutilizables
│       └── features/        # catalog, product, cart, checkout, account, admin
├── docs/                    # decisiones, contrato API y evidencias
├── docker-compose.yml       # servicios locales, si se aprueba Docker
└── README.md                # guía de ejecución del proyecto nuevo
```

Se propone un monorepo nuevo con `backend/` y `frontend/` independientes. Ambos conservan sus propios `package.json`. Se puede sumar una raíz con workspaces más adelante si simplifica los scripts, pero no es requisito para la V1.

### Tecnologías propuestas

| Área | Elección | Motivo |
| --- | --- | --- |
| API | NestJS + TypeScript | módulos, inyección de dependencias, guards y Swagger nativos para un backend mantenible. |
| Persistencia | PostgreSQL (Neon) + TypeORM | base administrada en nube, entidades y migraciones tipadas, esquema único y seed reproducible. |
| Autenticación | Passport + JWT access/refresh | Nest integra Passport; JWT evita sesiones de servidor y facilita SPA/API. |
| Validación | class-validator + ValidationPipe | DTOs consistentes y errores controlados. |
| Documentación | Swagger/OpenAPI | contrato navegable para el frontend y el portfolio. |
| Frontend | Angular actual + TypeScript + Angular Router | SPA estructurada y escalable. |
| Estado | Signals/servicios inicialmente | suficiente para la V1; NgRx sólo si la complejidad lo justifica. |
| Estilos | SCSS + tokens CSS + Angular CDK/Material opcional | sistema visual consistente sin encadenar la app a componentes genéricos. |
| Archivos | Cloudinary o S3 compatible en producción; disco local en desarrollo | Vercel/Render no deben ser fuente persistente de imágenes. |
| Cotización | proveedor configurable + caché diaria | ARS es fuente de verdad; USD es informativo y auditable. |
| Entregas | adaptador de envíos simulado | demuestra cotización y seguimiento sin afirmar una integración oficial. |
| Calidad | ESLint, Prettier, Jest, Supertest y Cypress/Playwright | cobertura de lógica, API y flujo de compra. |

El frontend se desplegará en Vercel, la API en Render (u otro PaaS compatible) y PostgreSQL en Neon. La versión exacta de Angular, Nest, TypeORM y los SDK de proveedores se fijará al crear el proyecto, utilizando documentación oficial vigente. No se deben copiar versiones de este repositorio legacy.

## 4. Diseño funcional y de datos

### Roles

- `CUSTOMER`: compra, gestiona su perfil y sus pedidos.
- `ADMIN`: administra productos, variantes, imágenes e inventario.

No se expondrá un endpoint público para escalar privilegios. El primer administrador se crea con seed/configuración controlada.

### Entidades nuevas o normalizadas

| Entidad | Propósito |
| --- | --- |
| `User` | identidad, perfil, estado, rol y credenciales locales. |
| `OAuthAccount` | proveedor (`google`/`github`), identificador externo y vínculo con usuario. |
| `RefreshToken` o sesión rotativa | revocación y rotación segura de sesiones JWT. |
| `Category` | categorías normalizadas en vez de texto libre. |
| `Product` | nombre, descripción, precio base, publicación y categoría. |
| `ProductVariant` | talle/SKU, precio efectivo y stock; es la unidad comprable. |
| `ProductImage` | URL, orden y texto alternativo. |
| `Cart` / `CartItem` | carrito y cantidad por variante. |
| `Order` / `OrderItem` | instantánea de compra, totales, estado e ítems. |
| `Payment` | proveedor, preference/payment ID, importe, estado y respuesta mínima necesaria. |
| `WebhookEvent` | idempotencia y auditoría de notificaciones entrantes. |
| `InventoryReservation` | unidades bloqueadas temporalmente, vencimiento y motivo de liberación. |
| `ExchangeRate` | cotización diaria, fecha de vigencia, moneda fuente y proveedor. |
| `Shipment` | método, dirección o sucursal, costo, estado y código de seguimiento simulado. |

El precio se representará con `DECIMAL(12,2)` en la base y se manipulará como string/decimal, nunca con `float`. El precio base y el cobro se expresan en ARS; USD se muestra como conversión estimada con fecha/fuente visible. Cada orden conserva una instantánea en ARS, la cotización aplicada y los precios de sus ítems. Jamás se confiará en precio, stock o total enviados por el cliente.

### Stock y reservas temporales

Agregar un producto al carrito **no reserva** unidades. La reserva se crea de forma transaccional al comenzar checkout o crear la preferencia de pago, con vencimiento inicial de 10 minutos (configurable).

1. La disponibilidad es `stock físico - reservas activas`.
2. Al iniciar checkout, el backend bloquea la variante y crea una reserva con `expiresAt`.
3. Un proceso programado libera reservas vencidas; además, cada operación crítica ignora o libera reservas expiradas para no depender sólo del scheduler.
4. El webhook de un pago aprobado convierte la reserva en descuento definitivo de stock y marca la orden como pagada, dentro de una transacción e idempotentemente.
5. Un pago rechazado, cancelado o una reserva vencida liberan unidades. Antes de crear la preferencia y al procesar el webhook se revalida disponibilidad.

Así se evita vender más unidades de las disponibles sin congelar inventario para alguien que sólo navega el carrito.

### Moneda, envíos y retiro

- Los importes de catálogo, checkout y Mercado Pago se cobran en ARS. USD es informativo hasta definir una operación internacional real.
- Un job/refresh periódico configurable obtiene la cotización BNA, la persiste y el frontend muestra fecha/hora y aviso de valor aproximado.
- Un `ShippingProvider` simulado calcula costo y fecha estimada por código postal/peso/regla de negocio y genera tracking ficticio. La experiencia puede inspirarse en Andreani/OCA, sin usar su marca, API ni afirmar una integración oficial.
- Retiro permite seleccionar uno o más puntos de demostración configurables.
- Una integración real con un operador requerirá contrato, cuenta, credenciales y términos del proveedor; queda fuera de esta simulación.

### Datos de demostración

1. Crear migraciones de PostgreSQL nuevas, sin reutilizar las tablas legacy.
2. Construir un seed idempotente con al menos 50 productos, categorías, variantes, stock, imágenes de uso permitido y usuarios demo.
3. Usar imágenes de fuentes con licencia compatible o assets generados; registrar autoría/licencia en `docs/` cuando corresponda.
4. Crear un administrador demo mediante variables/configuración de seed, nunca con contraseña fija expuesta.
5. Conservar `scripts_db/fs_db.sql` sólo como referencia histórica. Una eventual importación futura será un script separado, precedido de respaldo y validación.

La migración no debe trasladar el secreto de sesión legacy ni las credenciales incluidas en archivos de configuración.

## 5. Seguridad y autenticación

### Email y contraseña

- Hash de contraseñas con bcrypt o Argon2 (decidir uno y usarlo de forma uniforme).
- Registro, login, refresh, logout/revocación y `GET /auth/me`.
- Access token de vida corta y refresh token rotativo. Si se usan cookies, serán `httpOnly`, `secure` en producción y con `sameSite` evaluado para OAuth; si se usan tokens en memoria, no se guardarán en `localStorage`.
- Confirmación de email y recuperación de contraseña con tokens de un solo uso: recomendados antes de producción.
- Rate limiting en login, recuperación y webhook; CORS por lista de orígenes; Helmet; validación global; secretos sólo en variables de entorno.

### Google y GitHub

1. Angular dirige al endpoint de autorización del backend.
2. Nest/Passport valida el callback y busca o crea `User` + `OAuthAccount`.
3. El backend redirige al frontend mediante un flujo seguro previamente acordado; no expondrá secretos del proveedor.
4. Se documentan URLs de callback separadas para desarrollo y producción en Google Cloud Console y GitHub OAuth Apps.

Se deben definir las reglas de vinculación: qué ocurre si una cuenta OAuth trae un email que ya existe, o si GitHub no entrega email verificable.

## 6. Mercado Pago: flujo seguro de sandbox

1. El frontend solicita iniciar checkout y el backend reconsulta carrito/variantes, valida stock y crea reservas temporales.
2. El backend crea una orden pendiente y la preferencia de Mercado Pago usando el access token privado.
3. El frontend abre el checkout/redirección provisto por Mercado Pago.
4. Mercado Pago llama a `POST /payments/webhook`.
5. El backend verifica autenticidad según el mecanismo oficial vigente, consulta el pago en la API de Mercado Pago y actualiza `Payment`/`Order` y stock de manera idempotente.
6. El frontend consulta la orden o recibe actualización para mostrar éxito, pendiente o rechazo.

Puntos obligatorios: credenciales de prueba aisladas, URLs públicas de webhook para pruebas, no confiar en query params de retorno, registrar eventos sin datos sensibles y probar eventos repetidos/desordenados.

## 7. API inicial

La especificación definitiva se publica en Swagger y se versiona bajo `/api/v1`.

| Módulo | Endpoints V1 orientativos |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, callbacks OAuth. |
| Catálogo público | `GET /products`, `GET /products/:slug`, `GET /categories`, `GET /exchange-rates/current`. |
| Administración | `POST/PATCH/DELETE /admin/products`, endpoints de variantes e imágenes; protegidos por rol. |
| Carrito | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`. |
| Checkout y envío | `POST /checkout`, `POST /shipping/quotes`, `GET /pickup-points`. |
| Órdenes | `GET /orders`, `GET /orders/:id`. |
| Pagos | `POST /payments/preferences`, `POST /payments/webhook`. |

Los listados incorporarán paginación, filtros y orden documentados. Los DTOs devolverán sólo campos necesarios: nunca hashes, refresh tokens ni información privada del proveedor de pagos.

## 8. Frontend Angular y sistema visual

### Rutas propuestas

- Público: inicio, catálogo, categoría/búsqueda, detalle de producto, carrito, checkout, resultado de pago.
- Cuenta: login, registro, perfil, pedidos.
- Admin: dashboard, listado/formulario de productos e inventario.

### Componentes reutilizables

- Layout: `app-header`, `app-footer`, navegación móvil, contenedor y breadcrumb.
- Catálogo: `product-card`, `product-grid`, `product-gallery`, `price-display`, selector de talle/cantidad, filtros y paginador.
- Compra: `cart-drawer`, `cart-item`, resumen de orden, selector de entrega/retiro, seguimiento y estados de pago.
- Formularios: campos, validaciones accesibles, botones, modal, toast, loader y estado vacío/error.

El diseño partirá de los activos y paleta actuales (`#595045`, `#F2E5D5`, `#403831`, `#D9C9BA`, `#A69C94`), pero se rediseñará con una escala tipográfica, espaciado, estados de interacción, contraste AA y layout mobile-first. Antes de maquetar conviene definir una dirección visual en Figma o un pequeño design brief.

## 9. Plan de ejecución por fases

| Fase | Entregable verificable | Dependencias |
| --- | --- | --- |
| 0. Producto y marca | alcance final, decisiones de negocio, nombre, dirección visual y referencias | respuestas pendientes. |
| 1. Base del repositorio | nuevo repositorio/carpeta, `backend/` y `frontend/`, TypeScript, lint, formato, `.env.example`, README de arranque | Fase 0. |
| 2. Datos y backend base | TypeORM/PostgreSQL Neon, migraciones, seed de 50+ productos, health check, config, manejo de errores, Swagger | Fase 1. |
| 3. Identidad | auth local JWT, roles, OAuth Google/GitHub, tests de guards y flujo de sesión | cuentas OAuth. |
| 4. Carrito y promociones | wishlist, carrito de invitado/cuenta, fusión, cupones y cálculos del lado servidor | identidad y catálogo. |
| 5. Compra e inventario | reservas, envío/retiro demo, órdenes, MP sandbox y webhook idempotente | credenciales y URL pública. |
| 6. Administración | CRUD protegido de catálogo, variantes, imágenes, stock y cupones | flujo público de compra cerrado. |
| 7. Calidad | tests E2E, accesibilidad, CI, seguridad y observabilidad | funcionalidades completas. |
| 8. Producción | Vercel, Render, Neon, cuentas externas y README de portfolio | entorno de producción. |

Cada fase cierra sólo al aprobar demo funcional, pruebas relevantes y documentación actualizada. No se eliminará el código legacy hasta contar con una copia respaldada y un flujo nuevo equivalente.

## 10. Criterios de aceptación de la V1

- Un visitante navega catálogo, filtra y ve detalle con imágenes, precio, talle y stock.
- Un usuario se registra o inicia sesión con email, Google o GitHub.
- Un visitante conserva su carrito y, al iniciar sesión, sus ítems se fusionan sin superar el stock disponible.
- Un checkout crea una reserva que vence, libera stock correctamente y nunca confirma una venta sin disponibilidad.
- Un checkout sandbox crea una orden y el webhook actualiza estado, stock y reserva sin duplicar efectos.
- La interfaz muestra ARS como moneda de cobro y USD estimado con fecha de cotización.
- El usuario puede elegir envío simulado o retiro y ve el estado de la entrega/pedido.
- Un admin autenticado administra productos y stock; un cliente no puede acceder a dichas acciones.
- La API tiene Swagger, validación, errores coherentes y ninguna clave/versionada.
- La interfaz es responsive, accesible en navegación por teclado y presenta estados de carga/error/vacío.
- Las rutas críticas tienen tests automatizados y el README permite levantar el proyecto desde cero.

## 11. Variables de entorno previstas

Se versiona únicamente `.env.example`, nunca `.env`.

```dotenv
# backend
DATABASE_URL="mysql://USER:PASSWORD@HOST:3306/fashion_sale"
JWT_ACCESS_SECRET=""
JWT_REFRESH_SECRET=""
JWT_ACCESS_TTL="15m"
JWT_REFRESH_TTL="7d"
FRONTEND_URL="http://localhost:4200"
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
MERCADOPAGO_ACCESS_TOKEN=""
MERCADOPAGO_WEBHOOK_SECRET=""
STORAGE_PROVIDER="local"
EXCHANGE_RATE_PROVIDER=""
RESERVATION_TTL_MINUTES="10"

# frontend (nombres finales según Angular)
API_BASE_URL="http://localhost:3000/api/v1"
```

## 12. Preguntas iniciales y decisiones tomadas

Las respuestas recibidas se consolidaron en la sección 15. Las preguntas que todavía requieren elección concreta son: nombre, dirección visual final, módulos opcionales, proveedor de verificación telefónica y repositorio GitHub. Ver secciones 17 y 19.

## 13. Skills y herramientas

No es necesario instalar ninguna skill para comenzar la reingeniería: NestJS, Angular, TypeORM, Passport y Mercado Pago se trabajan con sus CLIs y documentación oficial.

Opcionalmente pueden aportar valor:

- `imagegen`: recomendable para crear fotografías/editoriales demo, banners y variantes raster originales del rediseño. No reemplaza un logo vectorial ni un sistema de diseño.
- Un plugin de Figma: útil si existe un archivo de diseño compartido para inspeccionar/exportar componentes, pero no es requisito.
- Un plugin de GitHub: útil cuando se configure CI, issues o pull requests; tampoco bloquea el desarrollo local.

Para integrar OAuth y Mercado Pago se necesitarán cuentas de desarrollador y secretos reales de prueba. No deben compartirse por chat ni guardarse en el repositorio.

## 14. Próximo paso

Elegir nombre y dirección visual, crear el repositorio nuevo y ejecutar el Hito 0. El roadmap de la sección 18 define el orden de implementación, responsabilidades de frontend/backend y criterios de salida.

## 15. Decisiones confirmadas

| Tema | Decisión |
| --- | --- |
| Tipo de tienda | Catálogo único de indumentaria; proyecto de portfolio, no marketplace de vendedores. |
| Alcance | V1 completa: catálogo, cuenta, administración, wishlist, cupones, carrito, checkout, pago sandbox, órdenes y entrega/retiro demo. No incluye reseñas ni panel de métricas. |
| Base de datos | PostgreSQL administrado por Neon. |
| Despliegue | Angular en Vercel y API NestJS en Render. |
| Datos | Seed con 50+ productos. Durante el desarrollo se usarán URLs de `placehold.co`; las fotos reales posteriores deberán contar con licencia de uso. |
| Catálogo inicial | Hombre y mujer; remeras, camisas, pantalones y vestidos. Hasta 4 colores y 5 talles por producto. |
| Variantes | SKU, color, imágenes, precio y stock por variante cuando corresponda. |
| Carrito/stock | Carrito de invitado fusionable con cuenta. Reserva en checkout por 10 minutos, con liberación automática y revalidación antes del pago. |
| Pagos | Mercado Pago en modo desarrollador/sandbox. |
| Monedas | ARS es moneda de cobro y fuente de verdad. USD es una referencia informativa calculada desde el último dólar billete vendedor disponible de BNA. |
| Envío | Gratis desde ARS 100.000. Cotización y tracking simulados; retiro en puntos demo configurables. |
| Identidad | Email/contraseña, Google y GitHub; confirmación de email, recuperación de contraseña y perfil enriquecido tras OAuth. |
| Sesión | Access token breve en memoria y refresh token rotativo en cookie `httpOnly`. Opción “mantener sesión”; se revoca por logout o por 48 horas de inactividad. |
| Diseño | Rebranding total bajo el nombre **Aura Noreste**: logo, favicon y sistema visual propios. Referencias funcionales: Dexter, Montagne y una tienda de moda editorial de Wix. |

### Aclaraciones de implementación

- Google y GitHub pueden aportar, según permisos y disponibilidad, nombre, email y avatar. No deben considerarse una fuente de teléfono o dirección verificados. Tras el primer acceso OAuth se mostrará un onboarding para completar perfil, teléfono y dirección.
- La confirmación real de teléfono exige un proveedor de SMS/WhatsApp y genera costo. Se diseñará una interfaz `PhoneVerificationProvider`; en desarrollo se usará un proveedor simulado y antes de producción se conectará el proveedor elegido.
- La cotización de BNA se tratará como referencia informativa: se guardará fecha/hora y se usará siempre el valor persistido para cada orden, no una cotización en vivo durante el pago. BNA publica compra y venta de dólar estadounidense; para mostrar equivalencia de un precio en pesos se utilizará la cotización **vendedora**.
- `placehold.co` se permite únicamente para desarrollar el layout y el seed inicial. No se copiarán fotografías, logos, textos ni identidad de Dexter, Montagne, Wix, Andreani u OCA.

### Recomendación: un repositorio, dos aplicaciones

Para esta V1 recomiendo **un único repositorio GitHub privado/público de portfolio**, con dos aplicaciones independientes dentro:

```text
nombre-del-proyecto/
├── apps/
│   ├── web/                 # Angular, despliega en Vercel
│   └── api/                 # NestJS, despliega en Render
├── packages/
│   └── contracts/           # opcional: tipos/contratos compartidos
├── docs/
└── README.md
```

Vercel y Render desplegarán carpetas distintas sin necesidad de repositorios separados. Este enfoque permite una rama o pull request que modifique simultáneamente un DTO de backend y su consumo de frontend, deja el historial de la V1 en un solo lugar y simplifica el README, los issues y la demo de portfolio. Dos repositorios sólo convienen si API y frontend tendrán equipos, ciclos de publicación o permisos realmente independientes.

## 16. Brief de diseño

El diseño toma de las referencias el énfasis en búsqueda, categorías visibles, claridad de disponibilidad, entrega/retiro y tarjetas de producto; no copiará sus marcas ni su interfaz. La navegación extensa de Montagne no es apropiada para el catálogo inicial acotado: se priorizarán categorías simples y filtros progresivos. Dexter resalta bien la disponibilidad por entrega/retiro, un comportamiento que trasladaremos a las tarjetas y al detalle del producto. [Dexter](https://www.dexter.com.ar/) y [Montagne](https://www.montagne.com.ar/categoria/155-destacados) sirven sólo como inspiración funcional.

Dirección propuesta: **contemporánea, limpia y editorial**, con fondos claros cálidos, tipografía sans-serif legible, una serif de acento para campañas/títulos, fotografía amplia y color de marca usado en CTAs y estados. Debe sentirse fresca y fácil de navegar, no como una copia de una tienda deportiva.

Principios no negociables:

- Mobile-first, con carrito accesible desde toda la navegación.
- Búsqueda visible; filtros comprensibles y reversibles.
- Precio, descuento, color/talle, stock y entrega visibles sin sorpresa al checkout.
- Estados de carga, vacío, error y confirmación diseñados, no sólo mensajes técnicos.
- Contraste AA, foco de teclado, textos alternativos y formularios con errores accesibles.

## 17. Opciones de nombre de fantasía

Son propuestas creativas preliminares. Antes de elegir una se debe validar disponibilidad en buscadores, dominio, redes sociales y registro de marca ante INPI; ninguna de estas opciones presupone disponibilidad legal.

| Nombre | Personalidad | Tagline de muestra |
| --- | --- | --- |
| **LÚMIA** | luminosa, contemporánea, unisex | Vestite a tu manera. |
| **NÓMADA** | urbana, libre, versátil | Lo que te acompaña. |
| **ÁTIKA** | editorial, con carácter, premium accesible | Tu ritmo. Tu forma. |
| **VÉLORA** | suave, elegante y moderna | Hecho para tu día. |
| **AURA NORTE** | fresca, local y memorable | Estilo en movimiento. |
| **TRAMA** | textil, cálida y auténtica | Todo empieza con una trama. |
| **MODO LINO** | simple, cálida y cotidiana | Vestir bien, todos los días. |
| **CLARA SUR** | minimalista, argentina y versátil | Una forma de habitar tu estilo. |
| **RIVA** | breve, dinámica y comercial | Elegí lo que va con vos. |
| **CÍRCULO** | inclusiva, gráfica y de comunidad | Tu espacio para vestir. |
| **VÉRTICE** | urbana, moderna y más audaz | Cambiá el ángulo. |
| **ORILLA** | relajada, humana y distintiva | Cerca de tu estilo. |

Nombre elegido: **Aura Noreste**. La identidad deberá evocar movimiento, clima cálido, cercanía y una impronta contemporánea de Misiones, sin caer en estereotipos turísticos.

## 18. Roadmap operativo de continuidad

Este roadmap está escrito para que se pueda retomar el trabajo en otra conversación o por otro desarrollador. Cada hito debe crear una rama, pull request, revisión y evidencia de prueba antes de pasar al siguiente.

### Hito 0 — Definición de producto y marca

**Objetivo:** cerrar decisiones que afectan datos, identidad y cuentas externas.

- Elegir nombre final y registrar la justificación en `docs/brand.md`.
- Definir logo, favicon, paleta, tipografías y tono de voz; crear `docs/design-system.md`.
- Confirmar módulos V1: wishlist, cupones y notificaciones transaccionales están incluidos; reseñas y métricas quedan fuera.
- Definir tabla de envío demo y puntos de retiro.
- Elegir proveedor final de SMS/WhatsApp para la verificación de teléfono.
- Crear repositorio GitHub y configurar ramas protegidas: `main`, `develop` y ramas `feature/*`, `fix/*`, `chore/*`.

**Criterio de salida:** brief de marca aprobado, backlog priorizado y repositorio creado.

### Hito 1 — Fundación del monorepo y calidad

**Backend**

- Crear NestJS con TypeScript, configuración por entorno, `/api/v1`, health check y Swagger.
- Configurar TypeORM con PostgreSQL local/Neon, entidades, migraciones y seed vacío.
- Incorporar logging estructurado, validación global, filtros de excepción, Helmet, CORS y rate limiting.

**Frontend**

- Crear Angular con routing, SCSS, lint/formato, environments y layout base.
- Implementar design tokens (color, espaciado, tipografía, radios, sombras) y componentes base: botón, input, select, modal, toast, loader y empty state.

**Infra/calidad**

- Añadir `.env.example`, `.gitignore`, ESLint, Prettier, hooks opcionales, CI de instalación/lint/test/build.
- Documentar comandos de desarrollo y arquitectura en el README raíz.

**Criterio de salida:** ambos proyectos compilan, API documentada responde y CI queda verde.

### Hito 2 — Datos y catálogo público

**Backend**

- Modelar/migrar `Category`, `Brand`, `Color`, `Size`, `Product`, `ProductVariant`, `ProductImage` y stock.
- Crear seed idempotente con 50+ productos, 3–4 colores y hasta 5 talles por producto; usar URLs `placehold.co` inicialmente.
- Implementar proveedor BNA: caché, auditoría de fecha/origen, actualización periódica configurable y fallback al último valor válido.

**Frontend**

- Implementar home, catálogo, buscador, filtros, orden, paginación y detalle de producto.
- Crear `product-card`, galería, selector de variante, `price-display` ARS/USD, estado de stock y disponibilidad de entrega.

**Criterio de salida:** el seed carga el catálogo y un visitante puede encontrar productos, elegir variante y ver sus precios/stock.

### Hito 3 — Identidad, perfil y seguridad

**Backend**

- Modelar `User`, `OAuthAccount`, `Address`, tokens/sesiones revocables y verificaciones de email/teléfono.
- Implementar registro, verificación de email, login local, refresh rotativo, logout y recuperación/restablecimiento de contraseña.
- Implementar Passport Google/GitHub, callbacks, vinculación segura de cuentas y onboarding para campos faltantes.
- Aplicar política de inactividad: actualizar `lastActivityAt`; rechazar/revocar refresh tokens tras 48 horas sin actividad. “Mantener sesión” permite renovar mientras exista actividad, no una sesión perpetua.
- Implementar abstracción SMS para teléfono y mock de desarrollo; registrar intentos y aplicar rate limiting.

**Frontend**

- Crear pantallas de registro, login, OAuth, verificación de email, recuperación y nueva contraseña.
- Crear onboarding OAuth y perfil: nombre, avatar, teléfono, direcciones y preferencias.
- Crear interceptor HTTP, guard de rutas, manejo de expiración y restauración de sesión.

**Criterio de salida:** usuario local u OAuth puede completar/confirmar perfil y mantener sesión activa sólo mientras la use dentro de la política definida.

### Hito 4 — Wishlist, carrito y promociones

**Backend**

- Modelar `Wishlist`, `WishlistItem`, `Cart`, `CartItem`, `Coupon` y reglas de descuento.
- Implementar carrito visitante mediante identificador seguro de cookie y carrito autenticado; fusionar cantidades con validación de stock al login.
- Implementar wishlist por usuario y cupones con fechas, cantidad máxima, mínimo de compra, descuento fijo/porcentual y uso por usuario.
- Calcular totales exclusivamente en servidor y guardar precio instantáneo de ítems en carrito/orden.

**Frontend**

- Agregar corazón de wishlist, página de favoritos y feedback inmediato.
- Implementar mini-carrito, página de carrito, edición de cantidades, eliminación y cupón.
- Mostrar subtotal, descuento, progreso a envío gratis y mensajes de stock insuficiente.

**Criterio de salida:** ningún precio, cupón o stock puede ser manipulado desde el navegador para alterar el total.

### Hito 5 — Checkout, entrega, inventario y pago

**Backend**

- Modelar `Order`, `OrderItem`, `InventoryReservation`, `Shipment`, `Payment` y `WebhookEvent`.
- Implementar reserva transaccional de 10 minutos, worker de vencimientos y revalidación de stock.
- Implementar cotizador de envío demo por código postal, peso y umbral de envío gratis ARS 100.000; ofrecer puntos de retiro configurables.
- Integrar Mercado Pago sandbox: preference, retorno, webhook firmado/verificado y consulta al proveedor para confirmar pagos.
- Hacer idempotentes los webhooks, pedidos y descuentos de stock; registrar transiciones de estado.

**Frontend**

- Implementar checkout por pasos: datos de contacto, dirección o retiro, entrega, revisión y pago.
- Crear pantallas de pago aprobado, pendiente, rechazado/cancelado y detalle de pedido.
- Mostrar cuenta regresiva de reserva y estados de entrega/tracking demo sin prometer información real.

**Criterio de salida:** desde carrito hasta orden pagada sandbox funciona incluso frente a reintentos de webhook y faltante de stock.

**Estado:** Hito 5 cerrado en local (flujo feliz con retorno desde Mercado Pago validado). Pendiente para pulir al final del Hito 5:

- Webhook: configurar `MERCADOPAGO_WEBHOOK_SECRET` y probar notificaciones reales, incluidas repetidas.
- Faltante de stock: probar pago aprobado con reserva vencida o sin stock (verificar `requiresRefund`).
- Producción (Render/Vercel): `MP_REDIRECT_URL`, `MERCADOPAGO_NOTIFICATION_URL`, cookie de refresh `sameSite: 'none'; secure` y URL de API sin hardcodear en el front.
- Carrito: pulido de la vuelta de rosca pendiente.

### Hito 6 — Administración de catálogo (posterior al flujo de compra)

Este hito se implementa después de que el recorrido público de compra funcione. No es un panel de métricas: es el backoffice necesario para que un administrador maneje el catálogo sin editar la base de datos.

**Backend**

- Proteger todos los endpoints de administración con rol `ADMIN`, auditoría de acciones y validación estricta.
- Implementar CRUD de categorías, marcas, colores, talles, productos, variantes, imágenes, stock y cupones.
- Garantizar slug y SKU únicos; paginación, filtros y borrado lógico/publicación controlada.
- Implementar carga segura de imágenes mediante el proveedor de almacenamiento elegido.

**Frontend**

- Crear layout de administración separado del storefront, con navegación lateral y guard de rol.
- Implementar listado y formularios de producto, variantes, imágenes, inventario y cupones.
- Incluir vista previa, validaciones claras, confirmación de acciones destructivas y estados de carga/error.

**Criterio de salida:** un administrador puede publicar, modificar y despublicar el catálogo e inventario desde la interfaz, sin privilegios disponibles para un cliente.

**Estado:** completado y probado en local. Queda para producción (Hito 8) reemplazar el almacenamiento de imágenes en disco local por Cloudinary o S3.

### Hito 7 — Calidad, accesibilidad y observabilidad

**Backend**

- Tests unitarios de servicios críticos y tests de integración para auth, permisos, stock, cupón, checkout y webhook.
- Limitar carga de archivos, sanitizar entradas, auditar acciones admin y revisar secretos/dependencias.

**Frontend**

- Tests de componentes/servicios y E2E de catálogo, autenticación, wishlist, carrito y checkout.
- Auditoría responsive, teclado, foco, lectores de pantalla, Lighthouse y estados de error.

**Infra/documentación**

- Configurar observabilidad, alertas de fallos de job/webhook y backups de Neon según el plan contratado.
- Actualizar Swagger, README, diagrama de arquitectura y guía de demo para portfolio.

**Criterio de salida:** flujos críticos cubiertos por pruebas y evidencia de calidad reproducible.

**Estado:** completado en `feat/hito-7-calidad`; la evidencia está en [CALIDAD.md](CALIDAD.md). Pendientes:

- Crear el branch `test` en Neon y cargar el secreto `DATABASE_URL_TEST` en GitHub para correr la integración en CI.
- Migrar la web a Angular 21: advisories *high* de Angular 19, que está fuera de soporte.
- Correr Lighthouse con datos y registrar los puntajes en CALIDAD.md.
- Revisión manual con lector de pantalla (NVDA o VoiceOver).

### Hito 8 — Cuentas externas y producción

1. Crear Neon, provisionar base y definir variables de entorno.
2. Crear app OAuth de Google y GitHub con callbacks de desarrollo; luego añadir URLs de Vercel/Render en producción.
3. Crear aplicación de Mercado Pago Developer, credenciales de prueba y webhook público de staging.
4. Configurar proveedor de correo y proveedor de SMS/WhatsApp elegidos.
5. Conectar repositorio GitHub a Vercel y Render; configurar secretos solamente en sus paneles.
6. Ejecutar migraciones, seed controlado y smoke tests de producción.

**Nunca** se deben pegar access tokens, claves privadas, contraseñas o URLs con secretos en issues, commits, README o chat.

## 19. Pendientes mínimos para iniciar Hito 0

1. Nombre elegido: **Aura Noreste**. Crear repositorio/slug sin espacios ni acentos, por ejemplo `aura-noreste`.
2. Dirección visual elegida: **Selva editorial**. Reseñas y métricas quedan fuera; las notificaciones transaccionales de la sección 21 quedan incluidas.
3. Definir la primera tabla de costos de envío y puntos de retiro demo.
4. Elegir proveedor de verificación telefónica cuando se llegue al Hito 3; por ahora se implementa mock de desarrollo.
5. Crear el repositorio nuevo en GitHub cuando se vaya a iniciar la implementación; no compartir credenciales.

## 20. Moneda: decisión de arquitectura

### Regla principal

`priceArs` es el único precio editable y persistente para un producto/variante. Nunca se almacenará un segundo precio editable en USD.

Guardar ARS y USD como campos independientes produciría precios desactualizados y conflictos: cada cambio de cotización obligaría a reescribir todo el catálogo y podría mostrar un producto con dos valores incompatibles. El backend cobra, valida cupones, calcula envío y crea la preferencia de Mercado Pago exclusivamente en ARS.

### Experiencia de usuario

El encabezado tendrá un selector persistente:

```text
Moneda: [ ARS ▾ ]              o              Moneda: [ USD ≈ ▾ ]
                                                1 USD = ARS 1.625,00 · BNA venta · actualizado 17:02
```

- La preferencia se guarda localmente como preferencia de presentación; no modifica precios, carrito ni orden.
- Si se elige USD, Angular toma `priceArs / bnaSellRate` y formatea el resultado como aproximado (`US$ 61,54 aprox.`).
- El checkout siempre reafirma el total cobrable en ARS y muestra la conversión sólo como referencia.
- Se incorporará un botón/ícono de actualización junto a la cotización. Éste llama al backend, no directamente a BNA desde el navegador.

### Responsabilidad backend vs. frontend

| Responsabilidad | Lugar |
| --- | --- |
| Consultar BNA, validar/normalizar respuesta, cachear, aplicar timeout y no saturar al proveedor | Backend NestJS |
| Exponer `GET /currency/current` con `sellRate`, `source`, `fetchedAt` y estado de caché | Backend NestJS |
| Actualizar automáticamente con intervalo configurable y usar último valor válido si BNA no responde | Backend NestJS |
| Mostrar ARS/USD, conservar preferencia y recalcular la presentación al recibir una nueva cotización | Frontend Angular |
| Cobros, descuentos, envío, reservas y Mercado Pago | Backend NestJS, siempre en ARS |

El botón de actualización se limitará por servidor (por ejemplo una solicitud de actualización por ventana de tiempo) para evitar que muchas personas disparen consultas simultáneas a BNA. Si la fuente no expone una API pública apta para consumo automatizado, se cambiará el adaptador sin modificar la interfaz de la app; esta validación se hará al implementar el proveedor.

## 21. Funciones excluidas y notificaciones incluidas

### Fuera de la V1

- Reseñas/calificaciones de productos.
- Panel de métricas de negocio. Este panel normalmente mostraría ventas, pedidos, ticket promedio, cupones y productos más vendidos; es valioso, pero no mejora el flujo de compra inicial y se puede sumar luego con datos reales.

### Notificaciones transaccionales incluidas

- Confirmación de registro y verificación de email.
- Inicio de recuperación y confirmación de cambio de contraseña.
- Confirmación de pedido, pago aprobado/pendiente/rechazado y vencimiento de reserva cuando corresponda.
- Actualización simulada de estado de entrega o aviso de pedido listo para retiro.

Se implementarán primero por email. Push, WhatsApp comercial y campañas de marketing quedan fuera de la V1; sólo se agregarían con consentimiento explícito del usuario.

## 22. Tres direcciones de diseño para Aura Noreste

Estas opciones son especificaciones visuales antes de producir logo y maquetas. Todas mantienen navegación simple, catálogo claro y la inspiración funcional acordada; la diferencia está en el tono de marca.

### Opción A — Selva editorial (recomendada)

- **Idea:** moda contemporánea con un guiño sutil al litoral: luz, textura, verdes apagados y materiales naturales. No usa ilustraciones literales de selva, hojas o cataratas.
- **Paleta:** marfil `#F7F3EC`, carbón `#1F2621`, verde yerba `#526451`, terracota suave `#B96E51`, arena `#DCCFBF`.
- **Tipografía:** `DM Sans` para interfaz + `Cormorant Garamond` para titulares de campaña.
- **Logo:** wordmark “aura noreste” en minúsculas, serif refinada; símbolo opcional formado por una curva de horizonte/aire, no un ícono turístico.
- **UI:** mucho espacio en blanco, tarjetas con bordes discretos, fotos grandes, CTAs oscuros y etiquetas de oferta terracota.
- **Sensación:** cálida, premium accesible, distintiva y apta tanto para mujer como hombre.

### Opción B — Litoral urbano

- **Idea:** una marca más joven y activa, con contraste alto, grilla editorial y acentos fuertes.
- **Paleta:** hueso `#F4F1EA`, tinta `#10151A`, azul río `#2D6073`, lima mate `#B4C85A`, coral `#FF6B4A`.
- **Tipografía:** `Manrope` para interfaz + `Space Grotesk` para títulos y precios destacados.
- **Logo:** sans-serif geométrica en mayúsculas `AURA NORESTE`, con monograma `AN` modular para favicon.
- **UI:** banner tipográfico, chips/filtros marcados, badges contrastados, animaciones breves y un carrito lateral más expresivo.
- **Sensación:** fresca, dinámica, unisex y más cercana a streetwear.

### Opción C — Bruma natural

- **Idea:** minimalismo sereno, prendas cotidianas y compra sin fricción.
- **Paleta:** blanco niebla `#FAFAF7`, gris grafito `#323331`, salvia `#899583`, rosa arcilla `#CFAE9A`, beige `#E8E0D4`.
- **Tipografía:** `Inter` para interfaz + `Lora` para titulares suaves.
- **Logo:** wordmark liviano en mayúsculas espaciadas; favicon con una `A` abstracta y redondeada.
- **UI:** bloques suaves, líneas finas, fotos limpias, microinteracciones contenidas, foco muy alto en legibilidad y checkout.
- **Sensación:** inclusiva, tranquila y atemporal.

### Criterio para elegir

Elegir **A** si querés una marca más propia, sofisticada y vinculada de forma sutil a Misiones; **B** si preferís más impacto y energía comercial; **C** si buscás máxima limpieza y una sensación universal. Mi recomendación es empezar con **A — Selva editorial**.
