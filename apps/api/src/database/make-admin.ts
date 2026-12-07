/** Da rol ADMIN a un usuario ya registrado: `npm run admin:grant -- email`. */
import dataSource from './data-source';

async function run() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Uso: npm run admin:grant -- <email>');

  await dataSource.initialize();
  try {
    const [, affected] = await dataSource.query<[unknown, number]>(
      `UPDATE "users" SET "role" = 'ADMIN' WHERE lower("email") = $1`,
      [email],
    );
    if (!affected) throw new Error(`No hay un usuario registrado con ${email}`);
    console.log(`Rol ADMIN asignado a ${email}`);
  } finally {
    await dataSource.destroy();
  }
}

run().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
