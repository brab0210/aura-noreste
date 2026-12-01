import { HttpErrorResponse } from '@angular/common/http';

/** Extrae el mensaje legible que devuelve la API (`{ message }`) o usa un fallback. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const message = (error.error as { message?: unknown } | null)?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  }
  return fallback;
}
