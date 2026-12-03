const STORAGE_KEY = 'aura.returnUrl';

/**
 * Acepta sólo rutas internas de la app ("/algo"). Rechaza URLs absolutas,
 * protocol-relative ("//host") y backslashes para evitar open redirect.
 */
export function safeReturnUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) {
    return null;
  }
  return url;
}

/** Guarda la ruta de retorno antes de salir a un proveedor OAuth (sólo una ruta, nunca tokens). */
export function rememberReturnUrl(url: string | null): void {
  try {
    if (url) sessionStorage.setItem(STORAGE_KEY, url);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // sessionStorage no disponible: se vuelve a la ruta por defecto.
  }
}

/** Lee y borra la ruta guardada. */
export function takeReturnUrl(): string | null {
  try {
    const url = sessionStorage.getItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    return safeReturnUrl(url);
  } catch {
    return null;
  }
}
