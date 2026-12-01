/**
 * Fixtures dos testes de integração. Cada arquivo de teste cria um CONDOMÍNIO ISOLADO
 * (CNPJ e e-mails únicos), com as 240 unidades e, se pedido, as cobranças do protótipo.
 * Assim os testes não dependem de apagar o banco (EventoHistorico é imutável).
 */
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurarApp } from '../src/bootstrap';
import { CalculoService } from '../src/calculo/calculo.service';
import { Relogio } from '../src/comum/relogio';
import { PrismaService } from '../src/prisma/prisma.service';
import { seedCobrancas } from '../src/seed/cobrancas-demo';
import { CONDOMINIO, CONDOMINOS_NOMEADOS, SENHA_DEMO } from '../src/seed/dados';
import { codigosUnidades, variacoesMensaisDemo } from '../src/seed/seed';

export interface CondominioTeste {
  id: string;
  emails: { sindico: string; adm: string; advogado: string };
}

export async function criarApp(): Promise<INestApplication> {
  const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = modulo.createNestApplication();
  configurarApp(app);
  await app.init();
  return app;
}

export async function criarCondominio(
  db: PrismaClient,
  opcoes: { comCobrancas?: boolean } = {},
): Promise<CondominioTeste> {
  const sufixo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const cond = await db.condominio.create({
    data: { ...CONDOMINIO, nome: `${CONDOMINIO.nome} (teste ${sufixo})`, cnpj: `teste-${sufixo}` },
  });
  await db.unidade.createMany({ data: codigosUnidades().map((u) => ({ ...u, condominioId: cond.id })) });
  const unidades = await db.unidade.findMany({ where: { condominioId: cond.id } });
  await db.condomino.createMany({
    data: unidades.map((u, i) => ({
      unidadeId: u.id,
      ...(CONDOMINOS_NOMEADOS[u.codigo] ?? {
        nome: `Morador ${u.codigo}`,
        cpf: `000.000.${String(i).padStart(3, '0')}-00`,
        email: `morador.${u.codigo.toLowerCase()}@exemplo.com.br`,
        telefone: '+5581990000000',
      }),
    })),
  });
  const emails = {
    sindico: `sindica.${sufixo}@teste.dev`,
    adm: `adm.${sufixo}@teste.dev`,
    advogado: `advogado.${sufixo}@teste.dev`,
  };
  const senhaHash = await bcrypt.hash(SENHA_DEMO, 4);
  await db.usuario.createMany({
    data: [
      {
        email: emails.sindico,
        nome: 'Marta Albuquerque',
        perfil: 'SINDICO',
        senhaHash,
        condominioId: cond.id,
      },
      {
        email: emails.adm,
        nome: 'Gestão Predial',
        perfil: 'ADMINISTRADORA',
        senhaHash,
        condominioId: cond.id,
      },
      {
        email: emails.advogado,
        nome: 'Dr. André Câmara',
        perfil: 'ADVOGADO',
        senhaHash,
        condominioId: cond.id,
      },
    ],
  });
  for (const v of variacoesMensaisDemo()) {
    await db.indiceMensal.upsert({
      where: { indice_competencia: { indice: 'INPC', competencia: v.competencia } },
      update: {},
      create: { indice: 'INPC', competencia: v.competencia, variacao: v.variacao, fonte: 'DEMO' },
    });
  }
  if (opcoes.comCobrancas) {
    const ids = await seedCobrancas(db, cond.id);
    const calculo = new CalculoService(db as PrismaService, new Relogio());
    for (const id of ids) await calculo.recalcular(db, id);
  }
  return { id: cond.id, emails };
}

/** Faz login e devolve o cookie de sessão. */
export async function login(app: INestApplication, email: string): Promise<string> {
  const r = await request(app.getHttpServer()).post('/api/auth/login').send({ email, senha: SENHA_DEMO });
  if (r.status !== 200) throw new Error(`login falhou para ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  const cookie = ([] as string[])
    .concat(r.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith('emdia_sessao='));
  if (!cookie) throw new Error('cookie de sessão ausente');
  return cookie.split(';')[0];
}

export async function cobrancaPorCodigo(db: PrismaClient, condominioId: string, codigo: string) {
  return db.cobranca.findFirstOrThrow({
    where: { unidade: { condominioId, codigo }, situacao: { notIn: ['QUITADA', 'ENCERRADA'] } },
  });
}
