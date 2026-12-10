import { test, expect } from './fixtures';

test.describe('Checkout', () => {
  test('retiro en sucursal hasta pago aprobado', async ({ page, api }) => {
    api.login();
    api.cart.push({ itemId: 'i-v2m', variantId: 'v2m', quantity: 2 });

    await page.goto('/checkout');
    await expect(page.getByRole('heading', { name: 'Finalizar compra' })).toBeVisible();
    await page.getByLabel('Nombre y apellido').fill('Ana Pérez');
    await page.getByLabel('Teléfono').fill('+54 3764 123456');
    await page.getByLabel('Email').fill('ana@test.dev');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await page.getByRole('radio', { name: /retiro/i }).check();
    await page.getByRole('radio', { name: /Posadas Centro/ }).check();
    await page.getByRole('button', { name: 'Continuar' }).click();

    await expect(page.getByRole('heading', { name: 'Revisá tu pedido' })).toBeVisible();
    await page.getByRole('button', { name: /Pagar/ }).click();

    await expect(page.getByRole('heading', { name: '¡Pago aprobado!' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bolsa (0)' })).toBeVisible();

    const checkout = api.calls.find((c) => c.path === '/checkout');
    expect(checkout?.headers['idempotency-key']).toBeTruthy();
    expect(Object.keys(checkout?.body as object)).not.toContain('totalArs');
  });

  test('sin datos de contacto no avanza y marca los campos', async ({ page, api }) => {
    api.login();
    api.cart.push({ itemId: 'i-v2m', variantId: 'v2m', quantity: 1 });
    await page.goto('/checkout');
    await page.getByLabel('Nombre y apellido').fill('');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Ingresá tu nombre (mín. 2 caracteres).')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Datos de contacto' })).toBeVisible();
  });
});
