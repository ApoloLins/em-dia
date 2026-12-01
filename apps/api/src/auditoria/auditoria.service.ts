import { Injectable } from '@nestjs/common';
import { Prisma, SituacaoCobranca } from '@prisma/client';
import { Ator, Db } from '../comum/tipos';

export interface NovoEvento {
  cobrancaId: string;
  ator: Ator;
  tipo: string;
  descricao: string;
  estadoAnterior?: SituacaoCobranca | null;
  estadoNovo?: SituacaoCobranca | null;
  conteudo?: Prisma.InputJsonValue;
  dataHora?: Date;
}

/**
 * Auditoria (RNF05, ADR03). Só existe INSERÇÃO: não há método de edição ou exclusão,
 * e o banco recusa UPDATE/DELETE por trigger. Sempre chamado dentro da mesma
 * transação da mudança que descreve.
 */
@Injectable()
export class AuditoriaService {
  async registrar(db: Db, e: NovoEvento): Promise<void> {
    await db.eventoHistorico.create({
      data: {
        cobrancaId: e.cobrancaId,
        usuarioId: e.ator.usuarioId ?? null,
        usuario: e.ator.descricao,
        tipo: e.tipo,
        descricao: e.descricao,
        estadoAnterior: e.estadoAnterior ?? null,
        estadoNovo: e.estadoNovo ?? null,
        conteudo: e.conteudo,
        ...(e.dataHora ? { dataHora: e.dataHora } : {}),
      },
    });
  }
}
