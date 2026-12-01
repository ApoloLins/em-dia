/** US08 (CA08.1, CA08.2), US09, US10 e escopo do advogado (RNF02). */
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { cobrancaPorCodigo, CondominioTeste, criarApp, criarCondominio, login } from './fixtures';

const prisma = new PrismaClient();
let app: INestApplication;
let cond: CondominioTeste;
let sindico: string;
let advogado: string;
const api = () => request(app.getHttpServer());

beforeAll(async () => {
  app = await criarApp();
  cond = await criarCondominio(prisma, { comCobrancas: true });
  sindico = await login(app, cond.emails.sindico);
  advogado = await login(app, cond.emails.advogado);
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

it('TL01: painel com 34 inadimplentes, distribuição e aptas a encaminhar', async () => {
  const r = await api().get('/api/indicadores').set('Cookie', sindico);
  expect(r.body).toMatchObject({ unidades: 240, inadimplentes: 34, percentualInadimplencia: 14.2 });
  expect(r.body.aptas.map((a: { unidade: string }) => a.unidade)).toEqual(
    expect.arrayContaining(['A-101', 'E-207']),
  );
  expect(r.body.propostas.map((p: { unidade: string }) => p.unidade)).toContain('B-402');
});

it('CA08.2: cobrança sem notificação com ciência é bloqueada com a exigência da RGN02', async () => {
  const c = await cobrancaPorCodigo(prisma, cond.id, 'D-305');
  const r = await api().post(`/api/cobrancas/${c.id}/encaminhar`).set('Cookie', sindico).send({});
  expect(r.status).toBe(409);
  expect(r.body.codigo).toBe('RGN02');
  expect(r.body.mensagem).toMatch(/^Encaminhamento bloqueado\./);
});

it('CA08.1: gera o dossiê em PDF, avisa o advogado e muda para Judicializada', async () => {
  const c = await cobrancaPorCodigo(prisma, cond.id, 'A-101');
  const r = await api().post(`/api/cobrancas/${c.id}/encaminhar`).set('Cookie', sindico).send({});
  expect(r.status).toBe(200);
  expect(r.body.protocolo).toMatch(/^EMD-2026-\d{4}$/);
  expect((await prisma.cobranca.findUniqueOrThrow({ where: { id: c.id } })).situacao).toBe('JUDICIALIZADA');

  const casos = await api().get('/api/judicial/casos').set('Cookie', advogado);
  const caso = casos.body.find((x: { unidade: string }) => x.unidade === 'A-101');
  expect(caso.dossie.protocolo).toBe(r.body.protocolo);
  const pdf = await api().get(`/api/dossies/${caso.dossie.id}/arquivo`).set('Cookie', advogado).buffer(true);
  expect(pdf.status).toBe(200);
  expect(pdf.body.subarray(0, 8).toString()).toBe('%PDF-1.4');
  expect(
    await prisma.caixaDeSaida.findFirst({ where: { cobrancaId: c.id, assunto: { contains: 'novo caso' } } }),
  ).not.toBeNull();
});

it('US09: advogado registra andamento e a quitação judicial (RGN05)', async () => {
  const c = await cobrancaPorCodigo(prisma, cond.id, 'A-101');
  expect((await api().post(`/api/judicial/casos/${c.id}/recebimento`).set('Cookie', advogado)).status).toBe(
    200,
  );
  const sem = await api()
    .post(`/api/judicial/casos/${c.id}/andamentos`)
    .set('Cookie', advogado)
    .send({ tipo: 'CITACAO', data: '2026-12-01', descricao: ' ' });
  expect(sem.status).toBe(422);
  const q = await api()
    .post(`/api/judicial/casos/${c.id}/andamentos`)
    .set('Cookie', advogado)
    .send({ tipo: 'QUITACAO', data: '2026-12-01', descricao: 'Acordo judicial cumprido' });
  expect(q.status).toBe(201);
  expect((await prisma.cobranca.findUniqueOrThrow({ where: { id: c.id } })).situacao).toBe('QUITADA');
});

it('RNF02: advogado não vê casos de outro advogado nem o painel; síndico não registra andamento', async () => {
  const outro = await criarCondominio(prisma, { comCobrancas: true });
  const outroAdv = await login(app, outro.emails.advogado);
  const b201 = await cobrancaPorCodigo(prisma, cond.id, 'B-201');
  expect(
    (
      await api()
        .post(`/api/judicial/casos/${b201.id}/andamentos`)
        .set('Cookie', outroAdv)
        .send({ tipo: 'CITACAO', data: '2026-12-01', descricao: 'x' })
    ).status,
  ).toBe(404);
  const seus = await api().get('/api/judicial/casos').set('Cookie', outroAdv);
  expect(seus.body.some((x: { id: string }) => x.id === b201.id)).toBe(false);
  expect((await api().get('/api/indicadores').set('Cookie', advogado)).status).toBe(403);
  expect(
    (await api().post(`/api/judicial/casos/${b201.id}/andamentos`).set('Cookie', sindico).send({})).status,
  ).toBe(403);
});
