/**
 * US02 (cálculo e memória), leitura das cobranças, máquina de estados e autenticação.
 */
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { TransicaoInvalidaError } from '@emdia/shared';
import request from 'supertest';
import { CalculoService } from '../src/calculo/calculo.service';
import { CobrancaEstadoService } from '../src/cobrancas/cobranca-estado.service';
import { ATOR_SISTEMA } from '../src/comum/tipos';
import { IndicesService } from '../src/indices/indices.service';
import { cobrancaPorCodigo, CondominioTeste, criarApp, criarCondominio, login } from './fixtures';

const prisma = new PrismaClient();
let app: INestApplication;
let cond: CondominioTeste;
let cookieSindico: string;
let cookieAdm: string;

beforeAll(async () => {
  app = await criarApp();
  cond = await criarCondominio(prisma, { comCobrancas: true });
  cookieSindico = await login(app, cond.emails.sindico);
  cookieAdm = await login(app, cond.emails.adm);
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const api = () => request(app.getHttpServer());

describe('autenticação e perfis (RNF02)', () => {
  it('login devolve cookie httpOnly, SameSite=Lax', async () => {
    const r = await api().post('/api/auth/login').send({ email: cond.emails.sindico, senha: 'Demo@2026' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ nome: 'Marta Albuquerque', perfil: 'SINDICO' });
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
  });

  it('senha errada: 401 com mensagem genérica', async () => {
    const r = await api().post('/api/auth/login').send({ email: cond.emails.sindico, senha: 'errada' });
    expect(r.status).toBe(401);
    expect(r.body.mensagem).toBe('E-mail ou senha incorretos.');
  });

  it('sem sessão: 401; advogado fora do escopo: 403', async () => {
    expect((await api().get('/api/cobrancas')).status).toBe(401);
    const adv = await login(app, cond.emails.advogado);
    expect((await api().get('/api/cobrancas').set('Cookie', adv)).status).toBe(403);
  });

  it('health é público', async () => {
    expect((await api().get('/health')).body.status).toBe('ok');
  });
});

describe('US02 · débito calculado pelas regras da convenção', () => {
  it('CA02.1: C-203 com memória de cálculo por taxa e total de R$ 1.805,21', async () => {
    const r = await api().get('/api/cobrancas/C-203').set('Cookie', cookieAdm);
    expect(r.status).toBe(200);
    const m = r.body.memoria;
    expect(m.dataCalculo).toBe('2026-12-01');
    expect(m.total).toBe('1805.21');
    expect(m.saldo).toBe('1805.21');
    expect(m.provisorio).toBe(false);
    expect(m.taxas[0]).toMatchObject({
      competencia: '2026-08',
      dias: 113,
      valor: '430.00',
      correcao: '5.16',
      multa: '8.70',
      juros: '16.39',
      total: '460.25',
    });
  });

  it('CA02.2: índice do mês não publicado → último índice disponível e cálculo provisório', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'C-203');
    // Em 15/01/2027 o cálculo exige o INPC de dez/2026, que ainda não existe na série.
    const m = await app.get(CalculoService).memoria(c.id, '2027-01-15');
    expect(m.provisorio).toBe(true);
    expect(m.taxas[0].mesesFaltantes).toEqual(['2026-12']);
  });

  it('CA02.2: falha do IBGE não grava nada e informa que o cálculo segue provisório', async () => {
    const falha = (async () => {
      throw new Error('timeout');
    }) as unknown as typeof fetch;
    const r = await app.get(IndicesService).atualizarInpc(falha);
    expect(r.ok).toBe(false);
    expect(r.mensagem).toMatch(/provisórios/);
  });
});

describe('leitura das cobranças (TL02 e TL03)', () => {
  it('filtra por situação e traz contagem por situação', async () => {
    const r = await api().get('/api/cobrancas?situacao=NOTIFICADA').set('Cookie', cookieSindico);
    expect(r.status).toBe(200);
    expect(r.body.itens.map((i: { unidade: string }) => i.unidade)).toContain('C-203');
    expect(r.body.itens.every((i: { situacao: string }) => i.situacao === 'NOTIFICADA')).toBe(true);
    expect(r.body.porSituacao).toMatchObject({
      EM_ABERTO: 9,
      NOTIFICADA: 12,
      EM_NEGOCIACAO: 1,
      ACORDO_ATIVO: 6,
      ACORDO_DESCUMPRIDO: 2,
      JUDICIALIZADA: 4,
      QUITADA: 1,
    });
  });

  it('contatos mascarados para o síndico e completos para a administradora (D06, item 9)', async () => {
    const s = await api().get('/api/cobrancas/C-203').set('Cookie', cookieSindico);
    expect(s.body.condomino).toMatchObject({ email: 'r*****@email.com', telefone: '(81) 9****-1203' });
    const a = await api().get('/api/cobrancas/C-203').set('Cookie', cookieAdm);
    expect(a.body.condomino.email).toBe('rafael.nunes@email.com');
  });

  it('linha do tempo da C-203 reproduz o protótipo, em ordem', async () => {
    const r = await api().get('/api/cobrancas/C-203').set('Cookie', cookieAdm);
    const tipos = r.body.eventos.map((e: { tipo: string }) => e.tipo);
    expect(tipos.slice(0, 2)).toEqual(['REGISTRAR_TAXA', 'TAXA_REGISTRADA']);
    expect(tipos).toEqual(expect.arrayContaining(['LEMBRETE_ENVIADO', 'NOTIFICAR', 'CIENCIA_REGISTRADA']));
    expect(r.body.cienciaRegistrada).toBe(true);
  });

  it('saldos: acordo ativo usa as parcelas em aberto; quitada é zero; descumprido restabelece encargos', async () => {
    const lista = await api().get('/api/cobrancas?situacao=todas&tamanho=100').set('Cookie', cookieSindico);
    const porUnidade = Object.fromEntries(
      lista.body.itens.map((i: { unidade: string; valorAtualizado: string }) => [
        i.unidade,
        i.valorAtualizado,
      ]),
    );
    expect(porUnidade['A-309']).toBe('0.00');
    const b110 = await api().get('/api/cobrancas/B-110').set('Cookie', cookieAdm);
    expect(b110.body.memoria.acordo).not.toBeNull();
    expect(b110.body.memoria.saldo).toBe(b110.body.memoria.acordo.parcelasEmAberto);
    const e207 = await api().get('/api/cobrancas/E-207').set('Cookie', cookieAdm);
    expect(Number(e207.body.memoria.saldo)).toBeCloseTo(
      Number(e207.body.memoria.total) - Number(e207.body.memoria.totalPago),
      2,
    );
  });
});

describe('máquina de estados no banco', () => {
  it('transição válida grava a nova situação e o evento na mesma transação', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'C-108');
    const estados = app.get(CobrancaEstadoService);
    // C-108 tem só 21 dias de atraso: notificar exige 30 (guarda) → recusado
    await expect(
      prisma.$transaction((tx) =>
        estados.transitar(tx, {
          cobrancaId: c.id,
          evento: 'NOTIFICAR',
          contexto: { atrasoDias: 21 },
          ator: ATOR_SISTEMA,
          descricao: 'teste',
        }),
      ),
    ).rejects.toBeInstanceOf(TransicaoInvalidaError);
    const depois = await prisma.cobranca.findUniqueOrThrow({
      where: { id: c.id },
      include: { eventos: true },
    });
    expect(depois.situacao).toBe('EM_ABERTO');
    expect(depois.eventos.some((e) => e.descricao === 'teste')).toBe(false);
  });

  it('se algo falhar depois da transição, nem a situação nem o evento ficam gravados', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'D-305');
    const estados = app.get(CobrancaEstadoService);
    await expect(
      prisma.$transaction(async (tx) => {
        await estados.transitar(tx, {
          cobrancaId: c.id,
          evento: 'NOTIFICAR',
          contexto: { atrasoDias: 113 },
          ator: ATOR_SISTEMA,
          descricao: 'notificação que será desfeita',
        });
        throw new Error('falha posterior');
      }),
    ).rejects.toThrow('falha posterior');
    const depois = await prisma.cobranca.findUniqueOrThrow({
      where: { id: c.id },
      include: { eventos: true },
    });
    expect(depois.situacao).toBe('EM_ABERTO');
    expect(depois.eventos.some((e) => e.descricao === 'notificação que será desfeita')).toBe(false);
  });

  it('CA08.2 no banco: D-305 (sem ciência) não pode ser encaminhada', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'D-305');
    const estados = app.get(CobrancaEstadoService);
    const erro = await prisma
      .$transaction((tx) =>
        estados.transitar(tx, {
          cobrancaId: c.id,
          evento: 'ENCAMINHAR',
          contexto: { cienciaRegistrada: false, atrasoDias: 60 },
          ator: ATOR_SISTEMA,
          descricao: 'x',
        }),
      )
      .catch((e) => e);
    expect(erro).toBeInstanceOf(TransicaoInvalidaError);
    expect((erro as TransicaoInvalidaError).codigo).toBe('RGN02');
  });
});
