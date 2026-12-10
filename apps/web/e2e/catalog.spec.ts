import { test, expect } from './fixtures';

test.describe('Catálogo', () => {
  test('lista productos y abre el detalle', async ({ page, api }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Catálogo · Aura Noreste');
    const card = page.getByRole('link', { name: 'Camisa Lino' });
    await expect(card).toBeVisible();

    await card.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Camisa Lino' })).toBeVisible();
    await expect(page.getByRole('button', { name: /L · Arena/ })).toBeDisabled();
    expect(api.calls.some((c) => c.path === '/catalog/products/camisa-lino')).toBe(true);
  });

  test('producto inexistente muestra un estado de error', async ({ page, api }) => {
    void api;
    await page.goto('/producto/no-existe');
    await expect(page.getByText('No encontramos esa prenda.')).toBeVisible();
  });
});
