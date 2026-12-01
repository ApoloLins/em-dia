/**
 * Roteiro do D05 pela API + critérios de aceite do MVP:
 * CA04.1, CA04.2, CA05.1, CA05.2, CA05.3, CA06.1, CA06.2, CA06.3, CA07.1, CA07.2 e RNF02 (403).
 */
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { CondominoAcessoService } from '../src/auth/condomino-acesso.service';
import { cobrancaPorCodigo, CondominioTeste, criarApp, criarCondominio, login } from './fixtures';

const prisma = new PrismaClient();
let app: INestApplication;
let cond: CondominioTeste;
let sindico: string;
let adm: string;
let condomino: string;
const api = () => request(app.getHttpServer());

async function sessaoCondomino(codigo: string): Promise<string> {
  const u = await prisma.unidade.findFirstOrThrow({ where: { condominioId: cond.id, codigo } });
  const link = await app.get(CondominoAcessoService).gerarLink(u.id);
  const token = decodeURIComponent(link.split('t=')[1]);
  const r = await api().post('/api/auth/condomino/link').send({ token });
  expect(r.status).toBe(200);
  return String(r.headers['set-cookie']).split(';')[0];
}

beforeAll(async () => {
  app = await criarApp();
  cond = await criarCondominio(prisma, { comCobrancas: true });
  sindico = await login(app, cond.emails.sindico);
  adm = await login(app, cond.emails.adm);
  condomino = await sessaoCondomino('C-203');
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('roteiro principal (D05)', () => {
  let propostaId: string;

  it('CA04.1: condômino vê só o débito da própria unidade, com a memória de cálculo', async () => {
    const r = await api().get('/api/me/debito').set('Cookie', condomino);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ unidade: 'C-203', primeiroNome: 'Rafael', situacao: 'NOTIFICADA' });
    expect(r.body.memoria.saldo).toBe('1805.21');
    expect(r.body.memoria.taxas).toHaveLength(4);
  });

  it('CA05.2: entrada de 10% é bloqueada com a regra violada', async () => {
    const r = await api()
      .post('/api/me/propostas')
      .set('Cookie', condomino)
      .send({ percentualEntrada: 10, numeroParcelas: 6, dataEntrada: '2026-12-10' });
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toBe('A entrada mínima é de 20% do débito (R$ 361,04).');
  });

  it('CA05.2: mais de 12 parcelas e parcela menor que R$ 150,00', async () => {
    const r = await api()
      .post('/api/me/propostas')
      .set('Cookie', condomino)
      .send({ percentualEntrada: 20, numeroParcelas: 13, dataEntrada: '2026-12-10' });
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toMatch(/no máximo 12 parcelas/);
    expect(r.body.mensagem).toMatch(/pelo menos R\$ 150,00/);
  });

  it('CA05.1: 20% + 6 parcelas é enviada e a cobrança passa a Em negociação', async () => {
    const r = await api()
      .post('/api/me/propostas')
      .set('Cookie', condomino)
      .send({ percentualEntrada: 20, numeroParcelas: 6, dataEntrada: '2026-12-10' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      valorEntrada: '361.04',
      valorParcela: '240.70',
      prazoResposta: '2026-12-08',
    });
    propostaId = r.body.id;
    expect((await cobrancaPorCodigo(prisma, cond.id, 'C-203')).situacao).toBe('EM_NEGOCIACAO');
  });

  it('CA05.3: segunda proposta informa que a anterior aguarda decisão', async () => {
    const r = await api()
      .post('/api/me/propostas')
      .set('Cookie', condomino)
      .send({ percentualEntrada: 30, numeroParcelas: 3, dataEntrada: '2026-12-10' });
    expect(r.status).toBe(409);
    expect(r.body.mensagem).toMatch(/aguardando a decisão/);
  });

  it('CA06.2: síndico não consegue recusar sem motivo', async () => {
    const r = await api()
      .post(`/api/propostas/${propostaId}/recusar`)
      .set('Cookie', sindico)
      .send({ motivo: '  ' });
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toBe('Escreva o motivo da recusa.');
  });

  it('TL06: proposta conferida com as regras da RGN03', async () => {
    const r = await api().get(`/api/propostas/${propostaId}`).set('Cookie', sindico);
    expect(r.body.regras.every((x: { ok: boolean }) => x.ok)).toBe(true);
    expect(r.body.regras[0].texto).toBe('Entrada de R$ 361,04 (mínimo 20%: R$ 361,04)');
  });

  it('CA06.1: aprovação → Acordo ativo, parcelas geradas e condômino avisado', async () => {
    const r = await api().post(`/api/propostas/${propostaId}/aprovar`).set('Cookie', sindico);
    expect(r.status).toBe(200);
    const d = await api().get('/api/cobrancas/C-203').set('Cookie', adm);
    expect(d.body.situacao).toBe('ACORDO_ATIVO');
    const parcelas = d.body.propostas[0].parcelas;
    expect(parcelas).toHaveLength(7);
    expect(parcelas.map((p: { valor: string }) => p.valor)).toEqual([
      '361.04',
      '240.70',
      '240.70',
      '240.70',
      '240.70',
      '240.70',
      '240.67',
    ]);
    const aviso = await prisma.caixaDeSaida.findFirst({
      where: { cobrancaId: d.body.id, assunto: { contains: 'acordo aprovado' } },
    });
    expect(aviso).not.toBeNull();
  });

  it('uma decisão não pode ser repetida (409)', async () => {
    expect((await api().post(`/api/propostas/${propostaId}/aprovar`).set('Cookie', sindico)).status).toBe(
      409,
    );
  });
});

describe('pagamentos (US07)', () => {
  it('CA07.2: pagamento parcial fora de acordo abate e mantém a cobrança aberta', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'D-305');
    const r = await api()
      .post(`/api/cobrancas/${c.id}/pagamentos`)
      .set('Cookie', adm)
      .send({ valor: 500, data: '2026-12-01' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ quitada: false, saldo: '1305.21' });
    expect((await prisma.cobranca.findUniqueOrThrow({ where: { id: c.id } })).situacao).toBe('EM_ABERTO');
  });

  it('CA07.1: pagamento ≥ débito atualizado → Quitada', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'C-108');
    const r = await api()
      .post(`/api/cobrancas/${c.id}/pagamentos`)
      .set('Cookie', adm)
      .send({ valor: 442.5, data: '2026-12-01' });
    expect(r.body.quitada).toBe(true);
    expect((await prisma.cobranca.findUniqueOrThrow({ where: { id: c.id } })).situacao).toBe('QUITADA');
  });

  it('RGN05: pagamento na cobrança judicializada é recusado (409)', async () => {
    const c = await cobrancaPorCodigo(prisma, cond.id, 'B-201');
    const r = await api()
      .post(`/api/cobrancas/${c.id}/pagamentos`)
      .set('Cookie', adm)
      .send({ valor: 10, data: '2026-12-01' });
    expect(r.status).toBe(409);
  });
});

describe('CA04.2: link com mais de 7 dias pede código de verificação', () => {
  it('link expirado → 401 LINK_EXPIRADO; código enviado pela caixa de saída libera o acesso', async () => {
    const u = await prisma.unidade.findFirstOrThrow({ where: { condominioId: cond.id, codigo: 'A-101' } });
    const jwt = app.get(JwtService);
    const velho = await jwt.signAsync(
      { unidadeId: u.id, escopo: 'link-condomino', iat: Math.floor(Date.now() / 1000) - 8 * 86400 },
      { secret: process.env.CONDOMINO_LINK_SECRET, expiresIn: 7 * 86400 },
    );
    const r = await api().post('/api/auth/condomino/link').send({ token: velho });
    expect(r.status).toBe(401);
    expect(r.body.codigo).toBe('LINK_EXPIRADO');
    expect((await api().get('/api/me/debito')).status).toBe(401);

    expect((await api().post('/api/auth/condomino/codigo').send({ token: velho })).status).toBe(200);
    const msg = await prisma.caixaDeSaida.findFirstOrThrow({
      where: { assunto: { contains: 'código de verificação' } },
      orderBy: { criadoEm: 'desc' },
    });
    const codigo = msg.corpo.match(/\d{6}/)![0];
    expect(
      (
        await api()
          .post('/api/auth/condomino/verificar')
          .send({ token: velho, codigo: '000000' === codigo ? '111111' : '000000' })
      ).status,
    ).toBe(401);
    const ok = await api().post('/api/auth/condomino/verificar').send({ token: velho, codigo });
    expect(ok.status).toBe(200);
    const cookie = String(ok.headers['set-cookie']).split(';')[0];
    expect((await api().get('/api/me/debito').set('Cookie', cookie)).body.unidade).toBe('A-101');
  });
});

describe('RNF02: cada perfil recebe 403 fora do seu escopo', () => {
  it.each([
    ['condômino', 'get', '/api/cobrancas'],
    ['condômino', 'get', '/api/propostas'],
    ['síndico', 'post', '/api/cobrancas/x/pagamentos'],
    ['síndico', 'get', '/api/me/debito'],
    ['administradora', 'post', '/api/propostas/x/aprovar'],
    ['administradora', 'get', '/api/propostas'],
    ['advogado', 'get', '/api/propostas'],
    ['advogado', 'post', '/api/importacoes'],
  ])('%s: %s %s → 403', async (perfil, metodo, rota) => {
    const cookie =
      perfil === 'condômino'
        ? condomino
        : perfil === 'síndico'
          ? sindico
          : perfil === 'administradora'
            ? adm
            : await login(app, cond.emails.advogado);
    const r = await (metodo === 'get' ? api().get(rota) : api().post(rota)).set('Cookie', cookie);
    expect(r.status).toBe(403);
  });
});
