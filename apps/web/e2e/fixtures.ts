import { test as base, expect } from '@playwright/test';
import { MockApi } from './mock-api';

export const test = base.extend<{ api: MockApi }>({
  api: async ({ page }, use) => {
    const api = new MockApi();
    await api.install(page);
    await use(api);
  },
});

export { expect };
