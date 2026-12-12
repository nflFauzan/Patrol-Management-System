import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { PostgresExceptionFilter } from './common/filters/postgres-exception.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    if (!process.env.JWT_ACCESS_SECRET && !process.env.JWT_SECRET) {
      throw new Error('FATAL: JWT_ACCESS_SECRET or JWT_SECRET must be set in production');
    }
    if (!process.env.DATABASE_URL) {
      throw new Error('FATAL: DATABASE_URL must be set in production');
    }
  }

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: !isProduction,
      bodyLimit: 10485760, // 10MB limit for image base64 uploads
    }),
  );

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Global PostgreSQL & HTTP exception filter (converts 22P02 UUID errors to 400)
  app.useGlobalFilters(new PostgresExceptionFilter());

  // Strict CORS configuration (no blind origin reflection in production)
  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
    : [];

  app.enableCors({
    origin: (origin, cb) => {
      if (!origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        cb(null, true);
        return;
      }
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        cb(null, true);
        return;
      }
      if (!isProduction && allowedOrigins.length === 0) {
        cb(null, true);
        return;
      }
      cb(new Error(`Origin ${origin} not allowed by CORS`), false);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    credentials: true,
  });

  // Clean semantic API prefix (all .php legacy routes removed)
  app.setGlobalPrefix('api/v1');

  const port = process.env.PORT
    ? parseInt(process.env.PORT, 10)
    : process.env.BACKEND_PORT
      ? parseInt(process.env.BACKEND_PORT, 10)
      : 3000;
  await app.listen(port, '0.0.0.0');

  logger.log(`=======================================================`);
  logger.log(`Patrol Backend API running on: http://localhost:${port}/api/v1`);
  logger.log(`WebSocket Gateway initialized (JWT-authenticated)`);
  logger.log(`=======================================================`);
}

bootstrap();
