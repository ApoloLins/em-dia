import { Prisma, PrismaClient } from '@prisma/client';
import { Perfil } from '@emdia/shared';

/** Cliente do banco: o PrismaClient ou uma transação em andamento. */
export type Db = PrismaClient | Prisma.TransactionClient;

/** Quem executa a ação, gravado no EventoHistorico (RNF05). */
export interface Ator {
  usuarioId?: string | null;
  /** Ex.: "Marta Albuquerque (Síndico)", "Sistema (régua automática)", "Condômino da unidade C-203" */
  descricao: string;
  perfil: Perfil | 'SISTEMA';
}

export const ATOR_SISTEMA: Ator = { descricao: 'Sistema', perfil: 'SISTEMA' };

const ROTULO_PERFIL: Record<string, string> = {
  SINDICO: 'Síndico',
  ADMINISTRADORA: 'Administradora',
  ADVOGADO: 'Advogado',
};

export function atorUsuario(u: { id: string; nome: string; perfil: string }): Ator {
  return {
    usuarioId: u.id,
    descricao: `${u.nome} (${ROTULO_PERFIL[u.perfil] ?? u.perfil})`,
    perfil: u.perfil as Perfil,
  };
}
