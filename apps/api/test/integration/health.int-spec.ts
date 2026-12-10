import { createTestApp, type TestContext } from './helpers';

describe('Health y observabilidad (integración)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  it('reporta la base arriba y propaga X-Request-Id', async () => {
    const res = await ctx
      .http()
      .get('/api/v1/health')
      .set('X-Request-Id', 'test-request-0001')
      .expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'up' });
    expect(res.headers['x-request-id']).toBe('test-request-0001');
  });

  it('genera un X-Request-Id propio si el entrante no es válido', async () => {
    const res = await ctx
      .http()
      .get('/api/v1/health')
      .set('X-Request-Id', '<script>')
      .expect(200);
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('rechaza cuerpos JSON por encima del límite', async () => {
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(200_000) }))
      .expect(413);
  });
});
