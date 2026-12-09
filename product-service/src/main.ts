import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { configureApp } from './setup-app.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const port = Number(process.env.PORT ?? 3002);
  await app.listen(port);
  Logger.log(`Product Service listening on http://localhost:${port}`, 'Bootstrap');
}

await bootstrap();
