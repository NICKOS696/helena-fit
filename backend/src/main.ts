import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';

// BigInt не сериализуется в JSON по умолчанию (ошибка "Do not know how to
// serialize a BigInt"). Payme-таймстампы хранятся как BigInt и попадают в
// ответы (например, история покупок) — отдаём их строкой.
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: true,
    rawBody: true,
  });

  // Не сообщаем наружу, на чём работает сервер
  app.disable('x-powered-by');

  // Увеличиваем лимит размера body до 50MB
  app.use(require('express').json({ limit: '50mb' }));
  app.use(require('express').urlencoded({ limit: '50mb', extended: true }));

  // Раздача статических файлов из папки uploads
  app.useStaticAssets(join(__dirname, '..', 'uploads'), {
    prefix: '/uploads/',
  });

  // В env можно указать несколько origin через запятую
  // (хелена-фит.рф и helena-fit.ru работают параллельно)
  app.enableCors({
    origin: [
      ...(process.env.TELEGRAM_APP_URL || 'http://localhost:5173').split(','),
      ...(process.env.ADMIN_PANEL_URL || 'http://localhost:5174').split(','),
    ].map((s) => s.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');

  const port = process.env.PORT || 3000;
  await app.listen(port);

  console.log(`🚀 Server is running on: http://localhost:${port}`);
  console.log(`📚 API documentation: http://localhost:${port}/api`);
}

bootstrap();
