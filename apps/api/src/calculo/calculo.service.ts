import { Injectable } from '@nestjs/common';
import {
  calcularDebito,
  D,
  DataISO,
  MemoriaDebito,
  ParametrosAcordo,
  ParametrosEncargos,
  saldoDevedor,
  SerieIndice,
} from '@emdia/shared';
import { deDate } from '../comum/datas-db';
import { naoEncontrado } from '../comum/erros';
import { Relogio } from '../comum/relogio';
import { Db } from '../comum/tipos';
import { PrismaService } from '../prisma/prisma.service';

export interface ResumoAcordo {
  propostaId: string;
  parcelasEmAberto: string;
  competencias: string[];
}

/** Memória de cálculo da cobrança: débito das taxas + pagamentos + saldo. */
export interface MemoriaCobranca extends MemoriaDebito {
  totalPago: string;
  /** Saldo devedor atualizado: o valor que aparece nas telas, notificações e dossiê. */
  saldo: string;
  acordo: ResumoAcordo | null;
  parametros: ParametrosEncargos & ParametrosAcordo & { indice: string };
}

/**
 * Módulo de cálculo: adapta o motor puro (pacote shared) aos dados do banco.
 * Fonte única do valor da dívida (ADR02).
 */
@Injectable()
export class CalculoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relogio: Relogio,
  ) {}

  async serie(db: Db, indice = 'INPC'): Promise<SerieIndice> {
    const linhas = await db.indiceMensal.findMany({ where: { indice } });
    return Object.fromEntries(linhas.map((l) => [l.competencia, l.variacao.toString()]));
  }

  async memoria(cobrancaId: string, data?: DataISO, db: Db = this.prisma): Promise<MemoriaCobranca> {
    const c = await db.cobranca.findUnique({
      where: { id: cobrancaId },
      include: {
        taxas: true,
        pagamentos: true,
        unidade: { include: { condominio: true } },
        propostas: {
          where: { situacao: 'APROVADA' },
          orderBy: { decididaEm: 'desc' },
          take: 1,
          include: { parcelas: true },
        },
      },
    });
    if (!c) throw naoEncontrado('Cobrança');
    const cond = c.unidade.condominio;
    const dataCalculo = data ?? this.relogio.hoje();
    const serie = await this.serie(db, cond.indiceCorrecao);
    const parametros = {
      percentualMulta: cond.percentualMulta.toString(),
      jurosMensal: cond.jurosMensal.toString(),
      entradaMinima: cond.entradaMinima.toString(),
      maxParcelas: cond.maxParcelas,
      parcelaMinima: cond.parcelaMinima.toString(),
      indice: cond.indiceCorrecao,
    };
    const taxas = c.taxas.map((t) => ({
      competencia: t.competencia,
      vencimento: deDate(t.vencimento),
      valor: t.valorOriginal.toString(),
    }));
    const debito = calcularDebito(taxas, parametros, serie, dataCalculo);
    const totalPago = c.pagamentos.reduce((acc, p) => acc.plus(p.valor.toString()), new D(0)).toFixed(2);

    let saldo: string;
    let acordo: ResumoAcordo | null = null;
    const proposta = c.propostas[0];
    if (c.situacao === 'QUITADA' || c.situacao === 'ENCERRADA') {
      saldo = '0.00';
    } else if (c.situacao === 'ACORDO_ATIVO' && proposta) {
      // Acordo ativo: parcelas em aberto (encargos congelados no acordo) mais as taxas que
      // chegaram depois do acordo, estas com encargos normais.
      const parcelasEmAberto = proposta.parcelas
        .filter((p) => p.situacao !== 'PAGA')
        .reduce((acc, p) => acc.plus(p.valor.toString()), new D(0));
      const fora = taxas.filter((t) => !proposta.competencias.includes(t.competencia));
      const debitoFora = calcularDebito(fora, parametros, serie, dataCalculo);
      const pagoFora = c.pagamentos
        .filter((p) => !p.parcelaId && proposta.decididaEm && p.criadoEm > proposta.decididaEm)
        .reduce((acc, p) => acc.plus(p.valor.toString()), new D(0));
      saldo = parcelasEmAberto.plus(saldoDevedor(debitoFora.total, pagoFora)).toFixed(2);
      acordo = {
        propostaId: proposta.id,
        parcelasEmAberto: parcelasEmAberto.toFixed(2),
        competencias: proposta.competencias,
      };
    } else {
      // Em aberto, notificada, em negociação, descumprida (RGN04: encargos restabelecidos
      // sobre o saldo) ou judicializada: débito atualizado menos tudo o que foi pago.
      saldo = saldoDevedor(debito.total, totalPago);
    }
    return { ...debito, totalPago, saldo, acordo, parametros };
  }

  /** Recalcula e grava valorAtualizado (lido pela TL02 e pelo painel, RNF01). */
  async recalcular(db: Db, cobrancaId: string): Promise<MemoriaCobranca> {
    const m = await this.memoria(cobrancaId, undefined, db);
    await db.cobranca.update({
      where: { id: cobrancaId },
      data: {
        valorAtualizado: m.saldo,
        dataCalculo: new Date(`${m.dataCalculo}T00:00:00Z`),
        calculoProvisorio: m.provisorio,
      },
    });
    return m;
  }

  /** Recalcula todas as cobranças abertas (tarefa diária e após nova publicação do índice). */
  async recalcularTodas(db: Db = this.prisma): Promise<number> {
    const abertas = await db.cobranca.findMany({
      where: { situacao: { notIn: ['QUITADA', 'ENCERRADA'] } },
      select: { id: true },
    });
    for (const c of abertas) await this.recalcular(db, c.id);
    return abertas.length;
  }
}
