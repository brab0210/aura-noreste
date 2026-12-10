import { join } from 'path';

/**
 * Entorno de los tests de integración. Corren contra una base dedicada
 * (`DATABASE_URL_TEST`, p. ej. un branch de Neon) que se BORRA y recrea en cada
 * archivo de test. Nunca contra la base de desarrollo ni producción.
 */
try {
  process.loadEnvFile(join(__dirname, '..', '..', '.env'));
} catch {
  // Sin .env (CI): se usan las variables del proceso.
}

const testUrl = process.env['DATABASE_URL_TEST']?.trim();
if (!testUrl) {
  throw new Error(
    'Falta DATABASE_URL_TEST: los tests de integración necesitan una base dedicada ' +
      '(ver apps/api/README.md › Tests de integración).',
  );
}
if (testUrl === process.env['DATABASE_URL']?.trim()) {
  throw new Error(
    'DATABASE_URL_TEST no puede ser igual a DATABASE_URL: la base de test se borra.',
  );
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: testUrl,
  DB_SYNCHRONIZE: 'false',
  FRONTEND_URL: 'http://localhost:4200',
  JWT_ACCESS_SECRET: 'test-access-secret',
  JWT_REFRESH_SECRET: 'test-refresh-secret',
  JWT_ACCESS_TTL: '15m',
  MERCADOPAGO_ACCESS_TOKEN: 'TEST-token',
  MERCADOPAGO_WEBHOOK_SECRET: 'test-webhook-secret',
  MERCADOPAGO_NOTIFICATION_URL: '',
  MP_REDIRECT_URL: '',
  ALERT_WEBHOOK_URL: '',
  GOOGLE_CLIENT_ID: '',
  GITHUB_CLIENT_ID: '',
});
