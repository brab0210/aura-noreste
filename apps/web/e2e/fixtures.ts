import { test as base, expect } from '@playwright/test';
import { MockApi } from './mock-api';

export const test = base.extend<{ api: MockApi; testCardSeen: boolean }>({
  /** Por defecto el aviso de tarjeta de prueba ya fue visto, para que no tape el carrito. */
  testCardSeen: [true, { option: true }],
  page: async ({ page, testCardSeen }, use) => {
    if (testCardSeen) {
      await page.addInitScript(() => {
        localStorage.setItem('aura.testCardSeen.guest', '1');
        localStorage.setItem('aura.testCardSeen.u1', '1');
      });
    }
    await use(page);
  },
  api: async ({ page }, use) => {
    const api = new MockApi();
    await api.install(page);
    await use(api);
  },
});

export { expect };
