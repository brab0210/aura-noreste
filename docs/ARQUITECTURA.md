# Arquitectura

Monorepo con dos aplicaciones independientes que se despliegan por separado: la web en Vercel y la API en Render (Hito 8). La base es PostgreSQL administrado en Neon.

## Vista general

```mermaid
flowchart LR
  subgraph Navegador
    W["Web Angular 19<br/>standalone + signals"]
  end

  subgraph API["API NestJS (/api/v1)"]
    direction TB
    MW["Helmet · CORS · límite 100 KB<br/>ValidationPipe · Throttler<br/>X-Request-Id + log"]
    AUTH[auth / users]
    CAT[catalog]
    COM[cart · wishlist · promotions]
    ORD[orders + worker de reservas]
    PAY[payments]
    ADM[admin + auditoría]
    OBS[observability<br/>health · alertas]
    MW --> AUTH & CAT & COM & ORD & PAY & ADM
  end

  DB[("PostgreSQL<br/>Neon")]
  MP["Mercado Pago<br/>(sandbox)"]
  BNA["Cotización BNA"]
  OA["Google / GitHub OAuth"]
  AL["Canal de alertas<br/>(Slack/Discord)"]

  W -- "HTTPS JSON<br/>Bearer (memoria) + cookie refresh httpOnly" --> MW
  AUTH & CAT & COM & ORD & PAY & ADM --> DB
  PAY -- "preferencia / consulta de pago" --> MP
  MP -- "webhook firmado (HMAC)" --> PAY
  MP -. "retorno del comprador" .-> W
  CAT --> BNA
  AUTH <--> OA
  ORD & PAY --> OBS --> AL
```

## Flujo de compra

```mermaid
sequenceDiagram
  autonumber
  actor C as Comprador
  participant W as Web
  participant A as API
  participant DB as PostgreSQL
  participant MP as Mercado Pago

  C->>W: Confirma el pedido
  W->>A: POST /checkout (contacto + entrega, Idempotency-Key)
  A->>DB: TX: bloquea variantes, valida stock, precios y cupón, crea orden y reserva (10 min)
  A-->>W: Orden PENDING_PAYMENT (totales del servidor)
  W->>A: POST /payments/preferences {orderId}
  A->>MP: Crea la preferencia con el total de la orden
  W->>MP: Redirige al checkout de MP
  MP->>A: POST /payments/webhook (firmado)
  A->>MP: GET pago (nunca confía en el cuerpo)
  A->>DB: TX idempotente: descuenta stock, consume reserva, registra cupón, PAID
  MP-->>W: Vuelve a /checkout/resultado
  W->>A: POST /orders/:id/payment/sync
  A-->>W: Estado confirmado
```

## Decisiones clave

| Tema | Decisión |
| --- | --- |
| Dinero | `DECIMAL(12,2)` en base; aritmética en centavos enteros (`common/money.ts`). ARS canónico; USD sólo informativo |
| Totales | Siempre en el servidor. El cliente sólo envía IDs, cantidades, cupón y datos de entrega |
| Stock | Reserva transaccional con bloqueo pesimista; se descuenta recién al confirmar el pago; worker y lecturas liberan reservas vencidas |
| Pagos | Webhook con firma HMAC verificada, estado consultado al proveedor y eventos deduplicados (`webhook_events`) |
| Sesión | Access token JWT de 15 min sólo en memoria; refresh rotativo en cookie `httpOnly` con revocación |
| Admin | `JwtAuthGuard` + `RolesGuard` en el servidor; el guard de Angular sólo oculta la UI |
| Configuración HTTP | `src/app.setup.ts` es compartido por `main.ts` y los tests de integración |

## Estructura

```text
apps/api/src/      módulos por dominio (controller, service, dto/, entities/)
apps/api/test/     integración (Jest + Supertest contra Neon test)
apps/web/src/app/  core/ (servicios, guards, interceptor), pages/, shared/
apps/web/e2e/      Playwright + API falsa en memoria
docs/              ROADMAP, ARQUITECTURA, CALIDAD, OPERACIONES, DEMO
```
