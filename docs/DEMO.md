# Guía de demo (portfolio)

Recorrido de 10 minutos que muestra producto, seguridad y calidad.

## Preparación

```powershell
npm run api:seed                      # catálogo demo (52 productos), idempotente
npm run api:admin -- admin@demo.dev   # tras registrar esa cuenta
npm run api:dev
npm run web:dev
```

Crear un cupón `DEMO10` (10 %) desde `/admin › Cupones`.

## Guion

1. **Catálogo** (`/`): filtro por categoría, búsqueda y cambio ARS/USD. La cotización BNA es sólo informativa y el cobro siempre es en ARS.
2. **Producto:** talle y color; una variante agotada aparece deshabilitada. Agregar a la bolsa como invitado.
3. **Bolsa:** progreso a envío gratis y cupón `DEMO10`. Mostrar en DevTools que el request no envía precios: los totales llegan del servidor.
4. **Ingreso:** crear cuenta (en desarrollo, el token de verificación vuelve en la respuesta) e iniciar sesión. La bolsa de invitado se fusiona.
5. **Seguridad en vivo:** en DevTools › Application no hay tokens en storage; el refresh es una cookie `httpOnly`.
6. **Checkout:** retiro en sucursal y revisión. Mostrar la cuenta regresiva de la reserva (10 min) y el `Idempotency-Key` en el request.
7. **Pago:** Mercado Pago sandbox con [tarjeta de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards). Requiere el túnel descripto en el README raíz.
8. **Backoffice** (`/admin`): editar stock y publicar o pausar un producto. Mostrar que un cliente recibe 403 y que la acción quedó en `admin_audit_logs`.
9. **Calidad:**
   - `npm run web:e2e -- --ui` corre los flujos y la auditoría axe en vivo;
   - `npm run api:test:int` cubre stock concurrente y webhooks repetidos;
   - Swagger en `http://localhost:3000/docs`;
   - `GET /api/v1/health` con `X-Request-Id`.

## Qué destacar

- Totales, stock y cupones sólo en el servidor, con aritmética en centavos.
- Reserva de stock transaccional, a prueba de concurrencia, y webhook idempotente verificado contra el proveedor.
- Access token sólo en memoria y refresh rotativo con revocación.
- Accesibilidad AA verificada automáticamente en cada PR, en desktop y mobile.
- Documentación: [ARQUITECTURA](ARQUITECTURA.md), [CALIDAD](CALIDAD.md), [OPERACIONES](OPERACIONES.md).
