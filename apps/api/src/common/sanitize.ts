import { Transform } from 'class-transformer';

// Caracteres de control salvo tab (\x09), salto de línea (\x0A) y retorno (\x0D).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
const HTML_TAGS = /<\/?[a-zA-Z][^<>]*>/g;

/**
 * Limpia texto libre ingresado por usuarios: quita etiquetas HTML y caracteres
 * de control, y recorta espacios. Angular ya escapa al renderizar; esto protege
 * los otros destinos del dato (emails transaccionales, exportaciones, logs).
 */
export function sanitizeText(value: string): string {
  return value
    .normalize('NFC')
    .replace(CONTROL_CHARS, '')
    .replace(HTML_TAGS, '')
    .trim();
}

/** Decorador para DTOs: aplica `sanitizeText` antes de validar. No toca no-strings. */
export const SanitizeText = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? sanitizeText(value) : value,
  );
