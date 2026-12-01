/**
 * Regras garantidas pelo próprio banco.
 * RNF05 (teste de aceite): UPDATE, DELETE e TRUNCATE em EventoHistorico falham.
 * Cada caso roda dentro de uma transação que é desfeita no fim (não deixa dados).
 */
import { PrismaClient } from '@prisma/client';
import { seedBase } from '../src/seed/seed';
import { CondominioTeste, criarCondominio } from './fixtures';

const prisma = new PrismaClient();
const DESFAZER = new Error('desfazer');
let cond: CondominioTeste;

/** Executa `fn` numa transação e sempre a desfaz. */
async function emTransacaoDesfeita(fn: (tx: PrismaClient) => Promise<void>): Promise<void> {
  await expect(
    prisma.$transaction(async (tx) => {
      await fn(tx as unknown as PrismaClient);
      throw DESFAZER;
    }),
  ).rejects.toBe(DESFAZER);
}

async function criarEvento(tx: PrismaClient): Promise<string> {
  const unidade = await tx.unidade.findFirstOrThrow({ where: { condominioId: cond.id, codigo: 'C-108' } });
  const cobranca = await tx.cobranca.create({
    data: { unidadeId: unidade.id, dataAbertura: new Date('2026-12-01') },
  });
  const evento = await tx.eventoHistorico.create({
    data: {
      cobrancaId: cobranca.id,
      usuario: 'Teste automatizado',
      estadoNovo: 'EM_ABERTO',
      tipo: 'TESTE',
      descricao: 'Evento criado pelo teste do RNF05',
    },
  });
  return evento.id;
}

beforeAll(async () => {
  cond = await criarCondominio(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('RNF05: EventoHistorico é somente de inserção', () => {
  it('recusa UPDATE', async () => {
    await emTransacaoDesfeita(async (tx) => {
      const id = await criarEvento(tx);
      await expect(
        tx.eventoHistorico.update({ where: { id }, data: { descricao: 'adulterado' } }),
      ).rejects.toThrow(/somente de inserção/);
    });
  });

  it('recusa DELETE', async () => {
    await emTransacaoDesfeita(async (tx) => {
      const id = await criarEvento(tx);
      await expect(tx.eventoHistorico.delete({ where: { id } })).rejects.toThrow(/somente de inserção/);
    });
  });

  it('recusa UPDATE e DELETE em SQL puro, fora do Prisma', async () => {
    await emTransacaoDesfeita(async (tx) => {
      await criarEvento(tx);
      await expect(tx.$executeRawUnsafe('UPDATE "EventoHistorico" SET "descricao" = \'x\'')).rejects.toThrow(
        /somente de inserção/,
      );
    });
    await emTransacaoDesfeita(async (tx) => {
      await criarEvento(tx);
      await expect(tx.$executeRawUnsafe('DELETE FROM "EventoHistorico"')).rejects.toThrow(
        /somente de inserção/,
      );
    });
  });

  it('recusa TRUNCATE', async () => {
    await emTransacaoDesfeita(async (tx) => {
      await expect(tx.$executeRawUnsafe('TRUNCATE "EventoHistorico"')).rejects.toThrow(/somente de inserção/);
    });
  });
});

describe('restrições do banco', () => {
  it('permite só uma cobrança aberta por unidade', async () => {
    await emTransacaoDesfeita(async (tx) => {
      const unidade = await tx.unidade.findFirstOrThrow({
        where: { condominioId: cond.id, codigo: 'C-108' },
      });
      await tx.cobranca.create({ data: { unidadeId: unidade.id, dataAbertura: new Date('2026-12-01') } });
      await expect(
        tx.cobranca.create({ data: { unidadeId: unidade.id, dataAbertura: new Date('2026-12-01') } }),
      ).rejects.toThrow(/Unique constraint/);
    });
  });
});

describe('seed de demonstração', () => {
  it('é idempotente: rodar de novo não duplica dados', async () => {
    const { condominioId } = await seedBase(prisma);
    const contar = async () => ({
      unidades: await prisma.unidade.count({ where: { condominioId } }),
      condominos: await prisma.condomino.count({ where: { unidade: { condominioId } } }),
      usuarios: await prisma.usuario.count({ where: { condominioId } }),
      indices: await prisma.indiceMensal.count({ where: { fonte: 'DEMO' } }),
    });
    const antes = await contar();
    await seedBase(prisma);
    await seedBase(prisma);
    expect(await contar()).toEqual(antes);
    expect(antes).toEqual({ unidades: 240, condominos: 240, usuarios: 3, indices: 9 });
  });
});
