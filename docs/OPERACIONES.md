# Operaciones y observabilidad

## Health check

`GET /api/v1/health` ejecuta `SELECT 1` contra la base.

- Responde `200 { status: 'ok', service, db: 'up', uptimeSeconds, timestamp }` si la base contesta.
- Responde `503` si la base no responde.

Está excluido del rate limiting. En Render, configurarlo como *Health Check Path*. Para un monitor externo (UptimeRobot, Better Stack o similar), apuntar a la misma URL con un intervalo de 5 minutos.

## Logs

Cada request se registra con método, path, status, duración y `rid=<X-Request-Id>`:

- `log` para 2xx y 3xx;
- `warn` para 4xx;
- `error` para 5xx.

El `X-Request-Id` entrante se respeta si es válido y, si no, se genera uno. Viaja en la respuesta, así que un reporte de error del usuario se puede cruzar con el log. Nunca se loguean la query string, los headers ni el cuerpo, porque pueden contener tokens o datos personales.

## Alertas

`AlertsService` registra un log estructurado `{"alert": ...}`. Si `ALERT_WEBHOOK_URL` está configurada (webhook entrante de Slack o Discord), además lo envía a ese canal. Una misma alerta no se reenvía antes de 5 minutos.

| Evento | Cuándo | Qué hacer |
| --- | --- | --- |
| `webhook-processing-failed` | Falló la consulta o la aplicación de un pago notificado. Mercado Pago reintenta | Revisar el log por `eventKey`. Si persiste, ver `webhook_events` con `status = FAILED` |
| `payment-requires-refund` | Pago aprobado que no pudo concretar la venta (monto distinto, orden cancelada o sin stock) | Devolver el pago desde el panel de Mercado Pago. Ver `payments.requires_refund = true` |
| `reservation-sweep-failed` | El worker no pudo liberar reservas vencidas | Revisar la conexión a la base. Las lecturas y los checkouts también liberan reservas, así que no se pierde stock |

Consultas útiles:

```sql
SELECT event_key, resource_id, error, processed_at FROM webhook_events WHERE status = 'FAILED' ORDER BY processed_at DESC;
SELECT order_id, provider_payment_id, status_detail FROM payments WHERE requires_refund;
```

## Backups de Neon

Neon guarda el historial de cambios (*point-in-time restore*) durante una ventana que depende del plan contratado. Hay que verificarla en *Settings › Storage* del proyecto.

1. **Restauración:** en la consola, *Branches › Restore* a un instante anterior, o crear un branch desde un punto del historial para inspeccionarlo sin tocar `main`.
2. **Antes de cada migración en producción:** crear un branch `pre-migracion-AAAAMMDD` desde `main`. Es instantáneo y sirve de punto de vuelta.
3. **Copia fuera de Neon** (recomendado si la ventana del plan es corta): un `pg_dump` periódico guardado fuera del proveedor.

   ```bash
   pg_dump "$DATABASE_URL" --format=custom --no-owner --file=aura-$(date +%F).dump
   ```

   Se puede automatizar con un workflow programado de GitHub Actions que use el secreto `DATABASE_URL` y suba el dump como artefacto privado con retención limitada.
4. **Branch de tests:** el branch `test`, que usa `DATABASE_URL_TEST`, se borra y recrea en cada corrida. No necesita backup y **nunca** debe ser `main`.

Nunca pegar connection strings en issues, commits ni chat. Viven sólo en `.env` (local) y en los paneles de Render, Vercel y GitHub.
