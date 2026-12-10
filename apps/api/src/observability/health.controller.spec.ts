// @nestjs/typeorm es ESM y Jest (CJS) no lo carga; acá no se usa DI.
jest.mock('@nestjs/typeorm', () => ({
  InjectDataSource: () => () => undefined,
}));

import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reporta ok cuando la base responde', async () => {
    const ds = { query: jest.fn().mockResolvedValue([{ '?column?': 1 }]) };
    const result = await new HealthController(ds as never).check();
    expect(result).toMatchObject({
      status: 'ok',
      service: 'aura-noreste-api',
      db: 'up',
    });
    expect(ds.query).toHaveBeenCalledWith('SELECT 1');
  });

  it('responde 503 si la base no responde', async () => {
    const ds = { query: jest.fn().mockRejectedValue(new Error('down')) };
    await expect(
      new HealthController(ds as never).check(),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
