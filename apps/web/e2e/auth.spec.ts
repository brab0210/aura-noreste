import { test, expect } from './fixtures';
import { PASSWORD } from './mock-api';

test.describe('Autenticación', () => {
  test('una ruta protegida pide login y vuelve a ella', async ({ page, api }) => {
    void api;
    await page.goto('/favoritos');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Ffavoritos/);

    await page.getByLabel('Email').fill('ana@test.dev');
    await page.getByLabel('Contraseña').fill(PASSWORD);
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await expect(page).toHaveURL(/\/favoritos$/);
    await expect(page.getByRole('heading', { name: 'Favoritos' })).toBeVisible();
  });

  test('credenciales inválidas se anuncian sin perder el formulario', async ({ page, api }) => {
    void api;
    await page.goto('/login');
    await page.getByLabel('Email').fill('ana@test.dev');
    await page.getByLabel('Contraseña').fill('incorrecta');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await expect(page.getByRole('alert')).toHaveText('Credenciales inválidas.');
    await expect(page.getByLabel('Email')).toHaveValue('ana@test.dev');
  });

  test('el access token nunca se guarda en storage', async ({ page, api }) => {
    api.login();
    await page.goto('/account');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const stored = await page.evaluate(() =>
      JSON.stringify({ ...localStorage, ...sessionStorage }),
    );
    expect(stored).not.toContain('e2e-token');
  });

  test('cerrar sesión vuelve al catálogo como invitado', async ({ page, api }) => {
    api.login();
    await page.goto('/');
    await page.getByRole('button', { name: 'Salir' }).click();
    await expect(page.getByRole('link', { name: 'Ingresar' })).toBeVisible();
  });
});
