import AppDataSource from './data-source';

/**
 * Vacía la base apuntada por DATABASE_URL (TRUNCATE ... RESTART IDENTITY CASCADE).
 * No toca la tabla de migraciones ni el esquema.
 *
 *   npm run db:reset -- --yes               catálogo, promos, carritos, pedidos, pagos (conserva usuarios)
 *   npm run db:reset -- --yes --with-users  vacía también usuarios y sus sesiones/direcciones
 *
 * Destructivo: exige --yes y se niega a correr con NODE_ENV=production.
 */
const USER_TABLES = new Set([
  'users',
  'addresses',
  'oauth_accounts',
  'refresh_tokens',
  'verification_tokens',
]);

async function run(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const withUsers = args.has('--with-users');

  if (process.env['NODE_ENV'] === 'production') {
    throw new Error('db:reset está deshabilitado con NODE_ENV=production.');
  }
  const url = process.env['DATABASE_URL'];
  if (!url) throw new Error('DATABASE_URL no está definida.');
  const target = (() => {
    try {
      const u = new URL(url);
      return `${u.hostname}${u.pathname}`;
    } catch {
      return '(URL inválida)';
    }
  })();

  await AppDataSource.initialize();
  const tables = AppDataSource.entityMetadatas
    .map((m) => m.tableName)
    .filter((t) => withUsers || !USER_TABLES.has(t));

  console.log(`Base: ${target}`);
  console.log(`Tablas a vaciar (${tables.length}): ${tables.join(', ')}`);
  console.log(
    withUsers ? 'Incluye usuarios.' : 'Conserva usuarios y sus sesiones.',
  );

  if (!args.has('--yes')) {
    console.log('\nNo se borró nada. Repetí con --yes para confirmar.');
    await AppDataSource.destroy();
    return;
  }

  const list = tables.map((t) => `"${t}"`).join(', ');
  await AppDataSource.query(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  console.log('Base vaciada.');
  await AppDataSource.destroy();
}

run().catch(async (err) => {
  console.error('Error en db:reset:', err instanceof Error ? err.message : err);
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
  process.exit(1);
});
