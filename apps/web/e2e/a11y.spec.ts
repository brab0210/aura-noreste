import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

const PAGES: { name: string; path: string; auth?: boolean; ready: string }[] = [
  { name: 'catálogo', path: '/', ready: 'Camisa Lino' },
  { name: 'producto', path: '/producto/camisa-lino', ready: 'Talle y color' },
  { name: 'bolsa', path: '/carrito', ready: 'Bolsa de compras' },
  { name: 'login', path: '/login', ready: 'Iniciar sesión' },
  { name: 'registro', path: '/register', ready: 'Bienvenida a Aura Noreste' },
  { name: 'checkout', path: '/checkout', auth: true, ready: 'Datos de contacto' },
  { name: 'favoritos', path: '/favoritos', auth: true, ready: 'Favoritos' },
  { name: 'pedidos', path: '/pedidos', auth: true, ready: 'Mis pedidos' },
];

test.describe('Accesibilidad (axe, WCAG 2.1 AA)', () => {
  for (const p of PAGES) {
    test(`${p.name} sin violaciones`, async ({ page, api }) => {
      if (p.auth) api.login();
      api.cart.push({ itemId: 'i-v2m', variantId: 'v2m', quantity: 1 });
      await page.goto(p.path);
      await expect(page.locator('main').getByText(p.ready).first()).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      const summary = results.violations.map(
        (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`,
      );
      expect(summary).toEqual([]);
    });
  }
});

test.describe('Teclado', () => {
  test('el skip link es lo primero y lleva al contenido', async ({ page, api }) => {
    void api;
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Saltar al contenido' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#contenido')).toBeFocused();
  });

  test('al navegar, el foco pasa al contenido nuevo', async ({ page, api }) => {
    void api;
    await page.goto('/');
    await page.getByRole('link', { name: 'Camisa Lino' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Camisa Lino' })).toBeVisible();
    await expect(page.locator('main#contenido')).toBeFocused();
    await expect(page).toHaveTitle('Prenda · Aura Noreste');
  });

  test('el login se completa sólo con teclado y el foco es visible', async ({ page, api }) => {
    void api;
    await page.goto('/login');
    await page.getByLabel('Email').focus();
    const outline = await page
      .getByLabel('Email')
      .evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');

    await page.keyboard.type('ana@test.dev');
    await page.keyboard.press('Tab');
    await page.keyboard.type('Sup3rSecreta!');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/account$/);
  });
});
