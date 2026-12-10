import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { SanitizeText, sanitizeText } from './sanitize';

describe('sanitizeText', () => {
  it('quita etiquetas HTML, caracteres de control y espacios sobrantes', () => {
    expect(
      sanitizeText('  <b>Ana</b>\u0000 Pérez <script>alert(1)</script> '),
    ).toBe('Ana Pérez alert(1)');
  });

  it('conserva texto legítimo: acentos, saltos de línea y signos', () => {
    const text = 'Remera 100% algodón\ncon cuello "redondo" & puños 2<3';
    expect(sanitizeText(text)).toBe(text);
  });

  it('el decorador sólo transforma strings', () => {
    class Dto {
      @SanitizeText() name: unknown;
    }
    expect(plainToInstance(Dto, { name: ' <i>Hola</i> ' }).name).toBe('Hola');
    expect(plainToInstance(Dto, { name: 42 }).name).toBe(42);
  });
});
