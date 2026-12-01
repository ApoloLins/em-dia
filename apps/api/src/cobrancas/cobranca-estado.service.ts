import { Injectable } from '@nestjs/common';
import { Prisma, SituacaoCobranca } from '@prisma/client';
import { ContextoTransicao, EventoCobranca, proximaSituacao } from '@emdia/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { naoEncontrado } from '../comum/erros';
import { Ator } from '../comum/tipos';

export interface Transicao {
  cobrancaId: string;
  evento: EventoCobranca;
  contexto?: ContextoTransicao;
  ator: Ator;
  descricao: string;
  /** Texto curto da coluna "Última ação" da TL02. */
  ultimaAcao?: string;
  conteudo?: Prisma.InputJsonValue;
  dataHora?: Date;
}

/**
 * ÚNICO ponto do sistema que grava Cobranca.situacao (o teste
 * "arquitetura.spec.ts" garante isso). Cada transição:
 *  1. trava a linha da cobrança (SELECT … FOR UPDATE);
 *  2. pede a próxima situação à máquina de estados do pacote shared
 *     (transição fora do diagrama → TransicaoInvalidaError → HTTP 409);
 *  3. grava a nova situação e o EventoHistorico na MESMA transação.
 */
@Injectable()
export class CobrancaEstadoService {
  constructor(private readonly auditoria: AuditoriaService) {}

  async transitar(
    tx: Prisma.TransactionClient,
    t: Transicao,
  ): Promise<{ de: SituacaoCobranca; para: SituacaoCobranca }> {
    const linhas = await tx.$queryRaw<{ situacao: SituacaoCobranca }[]>`
      SELECT "situacao" FROM "Cobranca" WHERE "id" = ${t.cobrancaId} FOR UPDATE`;
    if (linhas.length === 0) throw naoEncontrado('Cobrança');
    const de = linhas[0].situacao;
    const para = proximaSituacao(de, t.evento, t.contexto ?? {}) as SituacaoCobranca;
    await tx.cobranca.update({
      where: { id: t.cobrancaId },
      data: { situacao: para, ...(t.ultimaAcao ? { ultimaAcao: t.ultimaAcao } : {}) },
    });
    await this.auditoria.registrar(tx, {
      cobrancaId: t.cobrancaId,
      ator: t.ator,
      tipo: t.evento,
      descricao: t.descricao,
      estadoAnterior: de,
      estadoNovo: para,
      conteudo: t.conteudo,
      dataHora: t.dataHora,
    });
    return { de, para };
  }

  /** [início] → EM_ABERTO: registrarTaxa() abre a cobrança da unidade. */
  async abrir(
    tx: Prisma.TransactionClient,
    p: { unidadeId: string; dataAbertura: Date; ator: Ator; descricao: string; dataHora?: Date },
  ): Promise<string> {
    const situacao = proximaSituacao(null, 'REGISTRAR_TAXA') as SituacaoCobranca;
    const c = await tx.cobranca.create({
      data: { unidadeId: p.unidadeId, situacao, dataAbertura: p.dataAbertura, ultimaAcao: p.descricao },
    });
    await this.auditoria.registrar(tx, {
      cobrancaId: c.id,
      ator: p.ator,
      tipo: 'REGISTRAR_TAXA',
      descricao: p.descricao,
      estadoAnterior: null,
      estadoNovo: situacao,
      dataHora: p.dataHora,
    });
    return c.id;
  }
}
