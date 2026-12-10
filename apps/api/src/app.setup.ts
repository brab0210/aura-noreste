import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { uploadsDir } from './admin/storage.service';

/** Tamaño máximo de un cuerpo JSON o urlencoded. Las imágenes van por multipart. */
export const MAX_BODY_SIZE = '100kb';

/**
 * Configuración HTTP compartida entre `main.ts` y los tests de integración, para
 * que ambos ejerciten exactamente los mismos pipes, prefijos y middlewares.
 */
export function configureApp(app: NestExpressApplication): void {
  const configService = app.get(ConfigService);
  const frontendUrl = configService.get<string>(
    'FRONTEND_URL',
    'http://localhost:4200',
  );

  app.setGlobalPrefix('api/v1');
  app.useBodyParser('json', { limit: MAX_BODY_SIZE });
  app.useBodyParser('urlencoded', { limit: MAX_BODY_SIZE, extended: true });
  app.use(cookieParser());
  app.use(helmet());
  // Después de helmet: la web (otro origen) necesita poder mostrar las imágenes.
  app.useStaticAssets(uploadsDir(configService.get<string>('UPLOADS_DIR')), {
    prefix: '/uploads/',
    setHeaders: (res: { setHeader(name: string, value: string): void }) =>
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
  });
  app.enableCors({
    origin: frontendUrl.split(',').map((origin) => origin.trim()),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
