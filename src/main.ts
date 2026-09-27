import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // Solo activar si el backend está detrás de un proxy/balanceador (ej. Nginx);
  // si no, un cliente podría falsear X-Forwarded-For y saltarse el rate limit.
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);

  // SEGURIDAD: cabeceras HTTP
  app.use(helmet());

  // CORS solo aplica a navegadores (frontend web, Expo Web, Ionic/Capacitor).
  // Las apps móviles nativas (Flutter, React Native, Kotlin) no lo necesitan.
  const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';
  const origenesExtra = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origen) => origen.trim())
    .filter(Boolean);
  app.enableCors({
    origin: [frontendUrl, ...origenesExtra],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });

  app.useGlobalFilters(new HttpExceptionFilter());

  // SEGURIDAD: valida y transforma automáticamente los DTOs de entrada
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    }),
  );

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
  // eslint-disable-next-line no-console
  console.log(`🚀 backend-login escuchando en el puerto ${port}`);
}
bootstrap();
