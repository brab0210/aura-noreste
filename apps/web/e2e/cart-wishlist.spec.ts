import { test, expect } from './fixtures';

test.describe('Carrito y favoritos', () => {
  test('agrega a la bolsa, aplica cupón y quita productos', async ({ page, api }) => {
    void api;
    await page.goto('/producto/remera-yerba');
    await page.getByRole('button', { name: /M · Arena/ }).click();
    await page.getByRole('button', { name: 'Agregar a la bolsa' }).click();
    await expect(page.getByRole('link', { name: 'Carrito (1)' })).toBeVisible();

    await page.goto('/carrito');
    await expect(page.getByRole('heading', { name: 'Productos' })).toBeVisible();
    await expect(page.getByText('Te faltan')).toBeVisible();

    await page.getByLabel('Cupón de descuento').fill('NOEXISTE');
    await page.getByRole('button', { name: 'Aplicar' }).click();
    await expect(page.getByRole('alert')).toContainText('Cupón no encontrado');

    await page.getByLabel('Cupón de descuento').fill('aura10');
    await page.getByRole('button', { name: 'Aplicar' }).click();
    await expect(page.getByText('AURA10')).toBeVisible();

    await page.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.getByText('Tu carrito está vacío.').first()).toBeVisible();
  });

  test('no deja agregar más unidades que el stock', async ({ page, api }) => {
    api.cart.push({ itemId: 'i-v1m', variantId: 'v1m', quantity: 3 });
    await page.goto('/producto/remera-yerba');
    await page.getByRole('button', { name: /M · Arena/ }).click();
    await expect(page.getByText('Ya tenés todas las unidades disponibles en la bolsa.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Agregar a la bolsa' })).toBeDisabled();
  });

  test('marca y desmarca favoritos con sesión', async ({ page, api }) => {
    api.login();
    await page.goto('/producto/camisa-lino');
    const fav = page.getByRole('button', { name: /Favoritos|En favoritos/ });
    await fav.click();
    await expect(fav).toHaveAttribute('aria-pressed', 'true');

    await page.goto('/favoritos');
    await expect(page.getByRole('link', { name: 'Camisa Lino' })).toBeVisible();
    await page.getByRole('button', { name: /Quitar/ }).click();
    await expect(page.getByRole('link', { name: 'Camisa Lino' })).toHaveCount(0);
  });
});

test.describe('Tarjeta de prueba', () => {
  test.describe('primera visita', () => {
    test.use({ testCardSeen: false });

    test('muestra el aviso una sola vez y lo deja a mano junto al botón', async ({ page, api }) => {
      api.cart.push({ itemId: 'i-v2m', variantId: 'v2m', quantity: 1 });
      await page.goto('/carrito');
      const dialog = page.getByRole('dialog', { name: 'Probá el checkout' });
      await expect(dialog).toContainText('5031 7557 3453 0604');
      await dialog.getByRole('button', { name: 'Entendido' }).click();

      await page.reload();
      await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible();
      await expect(dialog).toBeHidden();
      await page.getByText('Ver datos de la tarjeta de prueba').click();
      await expect(page.getByText('5031 7557 3453 0604').first()).toBeVisible();
    });
  });

  test('sin cupo deshabilita la compra', async ({ page, api }) => {
    api.login();
    api.purchasesLeft = 0;
    api.cart.push({ itemId: 'i-v2m', variantId: 'v2m', quantity: 1 });
    await page.goto('/carrito');
    await expect(page.getByText('Ya usaste tus 2 compras de prueba.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Continuar al pago' })).toHaveAttribute('aria-disabled', 'true');
  });
});
