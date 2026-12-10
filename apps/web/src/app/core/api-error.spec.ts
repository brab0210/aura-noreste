import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorMessage } from './api-error';
import { formatArs } from './money';

describe('apiErrorMessage', () => {
  const err = (error: unknown) => new HttpErrorResponse({ status: 400, error });

  it('usa el mensaje de la API (string o primer elemento de lista)', () => {
    expect(apiErrorMessage(err({ message: 'Stock insuficiente' }), 'x')).toBe('Stock insuficiente');
    expect(apiErrorMessage(err({ message: ['email inválido', 'otro'] }), 'x')).toBe('email inválido');
  });

  it('cae al fallback si no hay mensaje legible', () => {
    expect(apiErrorMessage(err(null), 'Error genérico')).toBe('Error genérico');
    expect(apiErrorMessage(new Error('boom'), 'Error genérico')).toBe('Error genérico');
  });
});

describe('formatArs', () => {
  it('formatea pesos con dos decimales en es-AR', () => {
    const text = formatArs('25499.97').replace(/\u00a0/g, ' ');
    expect(text).toContain('25.499,97');
  });
});
