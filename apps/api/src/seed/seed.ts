/**
 * Seed idempotente da demonstração: pode rodar várias vezes sem duplicar dados.
 * Usado no start do Render (sem Shell no plano gratuito) e por `pnpm db:seed`.
 * `pnpm db:reset-demo` apaga o banco (migrate reset) e roda este seed de novo.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { D } from '@emdia/shared';
import { CalculoService } from '../calculo/calculo.service';
import { Relogio } from '../comum/relogio';
import { PrismaService } from '../prisma/prisma.service';
import { seedCobrancas } from './cobrancas-demo';
import {
  ANDARES,
  APTOS_POR_ANDAR,
  BLOCOS,
  CONDOMINIO,
  CONDOMINOS_NOMEADOS,
  INPC_ACUMULADO_DEMO,
  PRENOMES,
  SENHA_DEMO,
  SOBRENOMES,
  SUBSTITUICOES_UNIDADE,
  USUARIOS,
} from './dados';

const prisma = new PrismaClient();

/** Códigos das 240 unidades (A-101 … F-508), com a substituição B-108 → B-110. */
export function codigosUnidades(): { bloco: string; numero: string; codigo: string }[] {
  const out: { bloco: string; numero: string; codigo: string }[] = [];
  for (const bloco of BLOCOS) {
    for (const andar of ANDARES) {
      for (let apto = 1; apto <= APTOS_POR_ANDAR; apto++) {
        let codigo = `${bloco}-${andar}${String(apto).padStart(2, '0')}`;
        codigo = SUBSTITUICOES_UNIDADE[codigo] ?? codigo;
        out.push({ bloco, numero: codigo.slice(2), codigo });
      }
    }
  }
  return out;
}

/**
 * Converte o INPC acumulado de demonstração em variações mensais, para que o
 * produto (1+v) da competência até nov/2026 reproduza exatamente o acumulado.
 */
export function variacoesMensaisDemo(): { competencia: string; variacao: string }[] {
  const comps = Object.keys(INPC_ACUMULADO_DEMO).sort();
  return comps.map((c, i) => {
    const acc = new D(1).plus(INPC_ACUMULADO_DEMO[c]);
    const prox = i + 1 < comps.length ? new D(1).plus(INPC_ACUMULADO_DEMO[comps[i + 1]]) : new D(1);
    return { competencia: c, variacao: acc.div(prox).minus(1).toDecimalPlaces(8).toFixed(8) };
  });
}

function nomeFicticio(i: number): string {
  return `${PRENOMES[i % PRENOMES.length]} ${SOBRENOMES[(i * 7) % SOBRENOMES.length]}`;
}

function cpfFicticio(i: number): string {
  const n = String(100_000_000 + i * 37).slice(0, 9);
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}-00`;
}

export async function seedBase(db: PrismaClient = prisma): Promise<{ condominioId: string }> {
  const condominio = await db.condominio.upsert({
    where: { cnpj: CONDOMINIO.cnpj },
    update: {},
    create: CONDOMINIO,
  });

  const unidades = codigosUnidades();
  await db.unidade.createMany({
    data: unidades.map((u) => ({ ...u, condominioId: condominio.id })),
    skipDuplicates: true,
  });

  const semCondomino = await db.unidade.findMany({
    where: { condominioId: condominio.id, condominos: { none: {} } },
    select: { id: true, codigo: true },
    orderBy: { codigo: 'asc' },
  });
  if (semCondomino.length > 0) {
    await db.condomino.createMany({
      data: semCondomino.map((u, i) => {
        const nomeado = CONDOMINOS_NOMEADOS[u.codigo];
        if (nomeado) return { unidadeId: u.id, ...nomeado };
        const sufixo = u.codigo.replace('-', '').toLowerCase();
        return {
          unidadeId: u.id,
          nome: nomeFicticio(i),
          cpf: cpfFicticio(i),
          email: `morador.${sufixo}@exemplo.com.br`,
          telefone: `+55819${String(80000000 + i * 113).slice(0, 8)}`,
        };
      }),
    });
  }

  const senhaHash = await bcrypt.hash(SENHA_DEMO, 10);
  for (const u of USUARIOS) {
    await db.usuario.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, senhaHash, condominioId: condominio.id },
    });
  }

  for (const v of variacoesMensaisDemo()) {
    await db.indiceMensal.upsert({
      where: { indice_competencia: { indice: 'INPC', competencia: v.competencia } },
      update: {},
      create: { indice: 'INPC', competencia: v.competencia, variacao: v.variacao, fonte: 'DEMO' },
    });
  }

  return { condominioId: condominio.id };
}

/** Seed completo: base + cobranças do protótipo, com valores recalculados na data de cálculo. */
export async function seedCompleto(
  db: PrismaClient = prisma,
): Promise<{ condominioId: string; criadas: number }> {
  const { condominioId } = await seedBase(db);
  const criadas = await seedCobrancas(db, condominioId);
  if (criadas.length > 0) {
    const calculo = new CalculoService(db as PrismaService, new Relogio());
    await calculo.recalcularTodas(db);
  }
  return { condominioId, criadas: criadas.length };
}

async function main(): Promise<void> {
  const { condominioId, criadas } = await seedCompleto();
  const total = await prisma.unidade.count({ where: { condominioId } });
  const cobrancas = await prisma.cobranca.count({ where: { unidade: { condominioId } } });
  console.log(`[seed] Condomínio pronto: ${CONDOMINIO.nome} (${total} unidades).`);
  console.log(
    criadas > 0
      ? `[seed] ${criadas} cobranças de demonstração criadas.`
      : `[seed] Cobranças já existiam (${cobrancas}); nada foi duplicado.`,
  );
  console.log(`[seed] Usuários: ${USUARIOS.map((u) => u.email).join(', ')} · senha ${SENHA_DEMO}`);
}

if (require.main === module) {
  main()
    .catch((e) => {
      console.error('[seed] Falhou:', e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
