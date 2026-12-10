// @nestjs/typeorm es ESM y Jest (CJS) no lo carga; acá no se usa DI.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

import { auditPayload } from './audit.interceptor';

describe('auditPayload', () => {
  it('oculta claves sensibles en cualquier nivel', () => {
    expect(
      auditPayload({
        name: 'Cupón',
        password: 'x',
        nested: { accessToken: 'y', ok: 1 },
      }),
    ).toEqual({
      name: 'Cupón',
      password: '[REDACTED]',
      nested: { accessToken: '[REDACTED]', ok: 1 },
    });
  });

  it('resume cuerpos grandes en lugar de guardarlos completos', () => {
    const result = auditPayload({ description: 'a'.repeat(10_000), name: 'X' });
    expect(result).toMatchObject({
      truncated: true,
      keys: ['description', 'name'],
    });
  });

  it('cuerpo vacío o no objeto se guarda como null', () => {
    expect(auditPayload(undefined)).toBeNull();
    expect(auditPayload('texto')).toBeNull();
  });
});
