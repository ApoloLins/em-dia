import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configurarApp } from './bootstrap';
import { env } from './config/env';

async function main(): Promise<void> {
  const e = env();
  const app = await NestFactory.create(AppModule);
  configurarApp(app);
  // O Render termina o TLS na borda e repassa a requisição: confiar no proxy para cookies Secure.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);
  await app.listen(e.PORT, '0.0.0.0');
  Logger.log(
    `API ouvindo na porta ${e.PORT} · demo=${e.DEMO_MODE} · worker na API=${e.RUN_WORKER_IN_API}`,
    'EmDia',
  );
}

void main();
