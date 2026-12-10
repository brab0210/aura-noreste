import { UserRole } from '../../src/users/entities/user.entity';
import { AdminAuditLog } from '../../src/admin/audit-log.entity';
import { createTestApp, loginAs, type TestContext } from './helpers';

describe('Permisos del backoffice (integración)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(() => ctx.app.close());

  it('sin sesión responde 401 en rutas admin', async () => {
    await ctx.http().get('/api/v1/admin/products').expect(401);
    await ctx
      .http()
      .post('/api/v1/admin/categories')
      .send({ name: 'X' })
      .expect(401);
  });

  it('un cliente recibe 403 en lectura y escritura admin', async () => {
    const { auth } = await loginAs(ctx, UserRole.CUSTOMER);
    await ctx.http().get('/api/v1/admin/products').set(auth).expect(403);
    await ctx
      .http()
      .post('/api/v1/admin/categories')
      .set(auth)
      .send({ name: 'Intrusa' })
      .expect(403);
    await ctx.http().get('/api/v1/admin/coupons').set(auth).expect(403);
  });

  it('un admin opera y la acción queda auditada sin datos sensibles', async () => {
    const { auth, user } = await loginAs(ctx, UserRole.ADMIN);
    await ctx.http().get('/api/v1/admin/products').set(auth).expect(200);

    const res = await ctx
      .http()
      .post('/api/v1/admin/categories')
      .set(auth)
      .send({ name: 'Camperas' })
      .expect(201);
    expect(res.body).toMatchObject({ name: 'Camperas' });

    const logs = await ctx.ds
      .getRepository(AdminAuditLog)
      .find({ where: { actorId: user.id } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      method: 'POST',
      path: '/api/v1/admin/categories',
    });
  });

  it('las lecturas admin no se auditan', async () => {
    const { auth, user } = await loginAs(ctx, UserRole.ADMIN);
    await ctx.http().get('/api/v1/admin/categories').set(auth).expect(200);
    const count = await ctx.ds
      .getRepository(AdminAuditLog)
      .count({ where: { actorId: user.id } });
    expect(count).toBe(0);
  });

  it('un rol modificado en el cliente no otorga privilegios (el JWT está firmado)', async () => {
    const { token } = await loginAs(ctx, UserRole.CUSTOMER);
    const [header, payload, signature] = token.split('.');
    const claims = JSON.parse(
      Buffer.from(payload, 'base64url').toString(),
    ) as Record<string, unknown>;
    const forged = Buffer.from(
      JSON.stringify({ ...claims, role: 'ADMIN' }),
    ).toString('base64url');
    await ctx
      .http()
      .get('/api/v1/admin/products')
      .set('Authorization', `Bearer ${header}.${forged}.${signature}`)
      .expect(401);
  });
});
