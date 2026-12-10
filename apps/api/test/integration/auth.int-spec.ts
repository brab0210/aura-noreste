import { createTestApp, PASSWORD, type TestContext } from './helpers';

const REFRESH = /refresh_token=([^;]+)/;

function refreshCookie(res: { headers: Record<string, unknown> }): string {
  const cookies = (res.headers['set-cookie'] as string[] | undefined) ?? [];
  const match = cookies.map((c) => REFRESH.exec(c)).find(Boolean);
  if (!match) throw new Error('La respuesta no trae cookie refresh_token');
  return `refresh_token=${match[1]}`;
}

describe('Auth (integración)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  const email = 'ana.perez@test.dev';

  it('registra, verifica el email e inicia sesión sin exponer el hash', async () => {
    const reg = await ctx
      .http()
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, firstName: 'Ana', lastName: 'Pérez' })
      .expect(201);
    const token = (reg.body as { devVerificationToken: string })
      .devVerificationToken;
    expect(token).toBeTruthy();

    await ctx
      .http()
      .post('/api/v1/auth/verify-email')
      .send({ token })
      .expect(200);
    // El token es de un solo uso.
    await ctx
      .http()
      .post('/api/v1/auth/verify-email')
      .send({ token })
      .expect(400);

    const login = await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'ANA.PEREZ@test.dev', password: PASSWORD })
      .expect(200);
    const body = login.body as { accessToken: string; user: object };
    expect(body.accessToken).toBeTruthy();
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|password_hash/);

    const cookie = (login.headers['set-cookie'] as unknown as string[]).find(
      (c) => c.startsWith('refresh_token='),
    );
    expect(cookie).toMatch(/HttpOnly/i);

    const me = await ctx
      .http()
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${body.accessToken}`)
      .expect(200);
    expect(me.body).toMatchObject({ email });
  });

  it('rechaza email duplicado y credenciales inválidas', async () => {
    await ctx
      .http()
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD })
      .expect(409);
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email, password: 'incorrecta123' })
      .expect(401);
    await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email: 'nadie@test.dev', password: PASSWORD })
      .expect(401);
  });

  it('rechaza campos no permitidos (whitelist estricta)', async () => {
    await ctx
      .http()
      .post('/api/v1/auth/register')
      .send({ email: 'otro@test.dev', password: PASSWORD, role: 'ADMIN' })
      .expect(400);
  });

  it('rota el refresh token y revoca el anterior; logout invalida la sesión', async () => {
    const login = await ctx
      .http()
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const first = refreshCookie(login);

    const rotated = await ctx
      .http()
      .post('/api/v1/auth/refresh')
      .set('Cookie', first)
      .expect(200);
    const second = refreshCookie(rotated);
    expect(second).not.toBe(first);

    // Reusar el token ya rotado no funciona.
    await ctx
      .http()
      .post('/api/v1/auth/refresh')
      .set('Cookie', first)
      .expect(401);

    await ctx
      .http()
      .post('/api/v1/auth/logout')
      .set('Cookie', second)
      .expect(204);
    await ctx
      .http()
      .post('/api/v1/auth/refresh')
      .set('Cookie', second)
      .expect(401);
  });

  it('sin token o con token inválido, /auth/me responde 401', async () => {
    await ctx.http().get('/api/v1/auth/me').expect(401);
    await ctx
      .http()
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer no-es-un-jwt')
      .expect(401);
  });
});
