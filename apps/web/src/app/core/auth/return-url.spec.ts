import { rememberReturnUrl, safeReturnUrl, takeReturnUrl } from './return-url';

describe('return-url', () => {
  it('acepta sólo rutas internas', () => {
    expect(safeReturnUrl('/checkout?step=2')).toBe('/checkout?step=2');
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', 'checkout', '', null]) {
      expect(safeReturnUrl(bad)).withContext(String(bad)).toBeNull();
    }
  });

  it('take lee una sola vez y descarta valores inseguros', () => {
    rememberReturnUrl('/favoritos');
    expect(takeReturnUrl()).toBe('/favoritos');
    expect(takeReturnUrl()).toBeNull();

    sessionStorage.setItem('aura.returnUrl', '//evil.com');
    expect(takeReturnUrl()).toBeNull();
  });
});
