/**
 * US01 · importação da planilha de taxas vencidas.
 * CA01.1: registra as taxas e abre uma cobrança por unidade em atraso.
 * CA01.2: unidade inexistente é recusada e listada no resumo, sem impedir as demais.
 */
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { CondominioTeste, criarApp, criarCondominio, login } from './fixtures';

const prisma = new PrismaClient();
let app: INestApplication;
let cond: CondominioTeste;
let cookieAdm: string;

beforeAll(async () => {
  app = await criarApp();
  cond = await criarCondominio(prisma);
  cookieAdm = await login(app, cond.emails.adm);
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

const importar = (cookie: string, conteudo: Buffer | string, nome: string) =>
  request(app.getHttpServer())
    .post('/api/importacoes')
    .set('Cookie', cookie)
    .attach('arquivo', Buffer.isBuffer(conteudo) ? conteudo : Buffer.from(conteudo, 'utf8'), nome);

describe('US01 · importação de planilha', () => {
  it('CA01.1 e CA01.2: abre cobranças, registra taxas e recusa a unidade G-999 sem impedir as demais', async () => {
    const csv = [
      'unidade;competência;vencimento;valor',
      'C-203;08/2026;10/08/2026;430,00',
      'C-203;09/2026;10/09/2026;430,00',
      'C-203;10/2026;10/10/2026;430,00',
      'C-203;11/2026;10/11/2026;430,00',
      'A-102;11/2026;10/11/2026;430,00',
      'G-999;11/2026;10/11/2026;430,00',
    ].join('\n');
    const r = await importar(cookieAdm, csv, 'taxas_novembro_2026.csv');
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      linhasLidas: 6,
      taxasRegistradas: 5,
      cobrancasAbertas: 2,
      cobrancasAtualizadas: 0,
    });
    expect(r.body.recusadas).toEqual([
      { linha: 7, unidade: 'G-999', competencia: '2026-11', motivo: 'unidade G-999 não existe' },
    ]);

    const c203 = await prisma.cobranca.findFirstOrThrow({
      where: { unidade: { condominioId: cond.id, codigo: 'C-203' } },
      include: { taxas: true, eventos: { orderBy: { dataHora: 'asc' } } },
    });
    expect(c203.situacao).toBe('EM_ABERTO');
    expect(c203.taxas).toHaveLength(4);
    // O débito é calculado na hora pela convenção (US02): mesmo valor do teste do motor.
    expect(c203.valorAtualizado.toFixed(2)).toBe('1805.21');
    expect(c203.eventos[0]).toMatchObject({
      tipo: 'REGISTRAR_TAXA',
      estadoAnterior: null,
      estadoNovo: 'EM_ABERTO',
    });
    expect(c203.eventos.filter((e) => e.tipo === 'TAXA_REGISTRADA')).toHaveLength(4);
  });

  it('acrescenta taxas à cobrança aberta da unidade e recusa taxas repetidas, não vencidas e inválidas', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Taxas');
    ws.addRow(['Unidade', 'Competencia', 'Vencimento', 'Valor']);
    ws.addRow(['A-102', 'out/2026', new Date(Date.UTC(2026, 9, 10)), 430]);
    ws.addRow(['C-203', '2026-08', '2026-08-10', 430]);
    ws.addRow(['C-108', '12/2026', '10/12/2026', 430]);
    ws.addRow(['C108', '2026-13', 'amanhã', 'abc']);
    ws.addRow(['A-102', 'out/2026', '10/10/2026', 430]);
    const xlsx = Buffer.from(await wb.xlsx.writeBuffer());

    const r = await importar(cookieAdm, xlsx, 'taxas.xlsx');
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      linhasLidas: 5,
      taxasRegistradas: 1,
      cobrancasAbertas: 0,
      cobrancasAtualizadas: 1,
    });
    const motivos = r.body.recusadas.map((x: { motivo: string }) => x.motivo);
    expect(motivos).toEqual([
      'taxa de ago/2026 já registrada',
      'taxa ainda não vencida',
      'Competência inválida (use AAAA-MM).',
      'competência out/2026 repetida na planilha',
    ]);
    const a102 = await prisma.cobranca.findFirstOrThrow({
      where: { unidade: { condominioId: cond.id, codigo: 'A-102' } },
      include: { taxas: true },
    });
    expect(a102.taxas.map((t) => t.competencia).sort()).toEqual(['2026-10', '2026-11']);
  });

  it('recusa planilha sem as colunas obrigatórias', async () => {
    const r = await importar(cookieAdm, 'apartamento;mes\nC-203;08/2026', 'errada.csv');
    expect(r.status).toBe(422);
    expect(r.body.mensagem).toMatch(/Faltando: unidade, competencia, vencimento, valor/);
  });

  it('RNF02: síndico e advogado não importam taxas (403)', async () => {
    for (const email of [cond.emails.sindico, cond.emails.advogado]) {
      const r = await importar(await login(app, email), 'unidade;competencia;vencimento;valor', 'x.csv');
      expect(r.status).toBe(403);
    }
  });
});
