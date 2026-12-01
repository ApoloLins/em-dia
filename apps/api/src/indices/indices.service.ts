import { Injectable, Logger } from '@nestjs/common';
import { D } from '@emdia/shared';
import { CalculoService } from '../calculo/calculo.service';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

/** IBGE SIDRA: tabela 1736 (INPC), variável 44 (variação mensal, %), últimos 12 meses. */
export const URL_SIDRA_INPC =
  'https://apisidra.ibge.gov.br/values/t/1736/n1/all/v/44/p/last%2012?formato=json';

export interface VariacaoMensal {
  competencia: string;
  /** fração: "0.00180000" = 0,18% */
  variacao: string;
}

/**
 * Converte a resposta do SIDRA em variações mensais. A primeira linha é o cabeçalho;
 * D3C traz o mês ("202611") e V o valor em % ("0.18"). Valores "..." ou "-" são ignorados.
 */
export function interpretarSidra(dados: unknown): VariacaoMensal[] {
  if (!Array.isArray(dados)) throw new Error('Resposta do SIDRA em formato inesperado.');
  const out: VariacaoMensal[] = [];
  for (const linha of dados.slice(1)) {
    const mes = String((linha as Record<string, unknown>)?.D3C ?? '');
    const valor = String((linha as Record<string, unknown>)?.V ?? '').replace(',', '.');
    if (!/^\d{6}$/.test(mes) || !/^-?\d+(\.\d+)?$/.test(valor)) continue;
    out.push({
      competencia: `${mes.slice(0, 4)}-${mes.slice(4)}`,
      variacao: new D(valor).div(100).toDecimalPlaces(8).toFixed(8),
    });
  }
  return out;
}

export interface ResultadoAtualizacao {
  ok: boolean;
  gravados: string[];
  mensagem: string;
}

/**
 * Tarefa mensal do INPC (agendada na Fase 3). Se o IBGE falhar ou o mês ainda não
 * estiver publicado, nada é gravado e o motor usa o último índice disponível, marcando
 * o cálculo como provisório (CA02.2). Quando o índice sai, as cobranças são recalculadas.
 */
@Injectable()
export class IndicesService {
  private readonly log = new Logger('Indices');

  constructor(
    private readonly prisma: PrismaService,
    private readonly calculo: CalculoService,
  ) {}

  async atualizarInpc(buscar: typeof fetch = fetch): Promise<ResultadoAtualizacao> {
    let variacoes: VariacaoMensal[];
    try {
      const resp = await buscar(URL_SIDRA_INPC, { signal: AbortSignal.timeout(15_000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      variacoes = interpretarSidra(await resp.json());
    } catch (e) {
      const msg = `IBGE SIDRA indisponível (${e instanceof Error ? e.message : String(e)}). Mantido o último índice; cálculos ficam provisórios.`;
      this.log.warn(msg);
      return { ok: false, gravados: [], mensagem: msg };
    }

    const gravados: string[] = [];
    for (const v of variacoes) {
      const existente = await this.prisma.indiceMensal.findUnique({
        where: { indice_competencia: { indice: 'INPC', competencia: v.competencia } },
      });
      // Na demonstração, os índices de exemplo (fonte DEMO) não são sobrescritos.
      if (existente && existente.fonte === 'DEMO' && env().DEMO_MODE) continue;
      if (existente && existente.variacao.toFixed(8) === v.variacao) continue;
      await this.prisma.indiceMensal.upsert({
        where: { indice_competencia: { indice: 'INPC', competencia: v.competencia } },
        update: { variacao: v.variacao, fonte: 'IBGE_SIDRA' },
        create: { indice: 'INPC', competencia: v.competencia, variacao: v.variacao, fonte: 'IBGE_SIDRA' },
      });
      gravados.push(v.competencia);
    }
    if (gravados.length) await this.calculo.recalcularTodas();
    return {
      ok: true,
      gravados,
      mensagem: gravados.length
        ? `INPC atualizado: ${gravados.join(', ')}. Cobranças recalculadas.`
        : 'Nenhum mês novo publicado pelo IBGE.',
    };
  }

  async listar() {
    const linhas = await this.prisma.indiceMensal.findMany({ orderBy: { competencia: 'desc' }, take: 24 });
    return linhas.map((l) => ({
      indice: l.indice,
      competencia: l.competencia,
      variacao: l.variacao.toFixed(8),
      fonte: l.fonte,
    }));
  }
}
