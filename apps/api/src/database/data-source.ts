import { join } from 'path';
import { DataSource } from 'typeorm';

// Carga apps/api/.env para los comandos del CLI de TypeORM (migraciones).
try {
  process.loadEnvFile(join(__dirname, '..', '..', '.env'));
} catch {
  // Sin .env: se usan las variables del entorno del proceso.
}

/** DataSource exclusivo para migraciones. La API usa autoLoadEntities. */
export default new DataSource({
  type: 'postgres',
  url: process.env['DATABASE_URL'],
  ssl: { rejectUnauthorized: false },
  entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  synchronize: false,
  migrationsRun: false,
});
