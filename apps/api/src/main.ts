import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { uploadsDir } from './admin/storage.service';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);
  const frontendUrl = configService.get<string>(
    'FRONTEND_URL',
    'http://localhost:4200',
  );

  app.setGlobalPrefix('api/v1');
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

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Aura Noreste API')
    .setDescription('API del e-commerce Aura Noreste')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(
    'docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  await app.listen(configService.get<number>('PORT', 3000));
}
void bootstrap();
