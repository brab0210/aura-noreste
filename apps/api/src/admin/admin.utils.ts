import { ConflictException, NotFoundException } from '@nestjs/common';

export function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function pgCode(err: unknown): string | undefined {
  const e = err as { code?: string; driverError?: { code?: string } };
  return e?.driverError?.code ?? e?.code;
}

/** Traduce violaciones de unicidad y de clave foránea a un 409 legible. */
export async function guardConflicts<T>(
  operation: Promise<T>,
  messages: { unique?: string; reference?: string },
): Promise<T> {
  try {
    return await operation;
  } catch (err) {
    if (pgCode(err) === '23505' && messages.unique) {
      throw new ConflictException(messages.unique);
    }
    if (pgCode(err) === '23503' && messages.reference) {
      throw new ConflictException(messages.reference);
    }
    throw err;
  }
}

export function found<T>(value: T | null, message: string): T {
  if (!value) throw new NotFoundException(message);
  return value;
}
