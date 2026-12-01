import { INestApplication, RequestMethod } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { FiltroErros } from './comum/filtro-erros';
import { env } from './config/env';

/**
 * Lista de origens do web. No Render, fromService (property: host) entrega só o
 * host ("emdia-web.onrender.com"); aqui ele vira "https://emdia-web.onrender.com".
 */
export function origensWeb(valor: string): string[] {
  return valor
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean)
    .map((o) => (/^https?:\/\//.test(o) ? o : `https://${o}`));
}

/**
 * Configuração comum da aplicação (usada pelo main.ts e pelos testes e2e).
 * - Prefixo /api em todas as rotas, exceto /health (Render) e /docs (Swagger).
 * - CORS liberado apenas para a origem do web e para localhost.
 */
export function configurarApp(app: INestApplication): INestApplication {
  const e = env();
  app.use(cookieParser());
  app.useGlobalFilters(new FiltroErros());
  app.setGlobalPrefix('api', { exclude: [{ path: 'health', method: RequestMethod.GET }] });

  const origensPermitidas = new Set(origensWeb(e.WEB_ORIGIN));
  app.enableCors({
    credentials: true,
    origin: (origin, cb) => {
      if (!origin) return cb(null, true); // chamadas servidor a servidor (proxy do Next)
      const local = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      cb(null, local || origensPermitidas.has(origin));
    },
  });

  const doc = new DocumentBuilder()
    .setTitle('Em Dia · API')
    .setDescription('Cobrança condominial do vencimento à quitação (N2 de APS)')
    .setVersion('1.0')
    .addCookieAuth('emdia_sessao')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  return app;
}
