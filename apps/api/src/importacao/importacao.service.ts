import { Injectable } from '@nestjs/common';
import { brl, linhaImportacaoSchema, rotuloCompetencia } from '@emdia/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CalculoService } from '../calculo/calculo.service';
import { CobrancaEstadoService } from '../cobrancas/cobranca-estado.service';
import { paraDate } from '../comum/datas-db';
import { invalido } from '../comum/erros';
import { Relogio } from '../comum/relogio';
import { Ator } from '../comum/tipos';
import { PrismaService } from '../prisma/prisma.service';
import { LinhaBruta, lerPlanilha } from './planilha';

export interface LinhaRecusada {
  linha: number;
  unidade: string;
  competencia: string;
  motivo: string;
}

export interface ResumoImportacao {
  importacaoId: string;
  linhasLidas: number;
  taxasRegistradas: number;
  cobrancasAbertas: number;
  cobrancasAtualizadas: number;
  recusadas: LinhaRecusada[];
}

export interface ArquivoRecebido {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

/**
 * US01 · importação da planilha de taxas vencidas.
 * CA01.1: registra as taxas e abre uma cobrança por unidade em atraso.
 * CA01.2: linha com unidade inexistente é recusada e listada no resumo, sem impedir as demais.
 */
@Injectable()
export class ImportacaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly estados: CobrancaEstadoService,
    private readonly auditoria: AuditoriaService,
    private readonly calculo: CalculoService,
    private readonly relogio: Relogio,
  ) {}

  async importar(condominioId: string, arquivo: ArquivoRecebido, ator: Ator): Promise<ResumoImportacao> {
    if (!arquivo?.buffer?.length) throw invalido('ARQUIVO_AUSENTE', 'Envie a planilha (.xlsx ou .csv).');
    const linhas = await lerPlanilha(arquivo.buffer, arquivo.originalname);
    const hoje = this.relogio.hoje();

    const unidades = new Map(
      (
        await this.prisma.unidade.findMany({ where: { condominioId }, select: { id: true, codigo: true } })
      ).map((u) => [u.codigo, u.id]),
    );
    const jaRegistradas = new Set(
      (
        await this.prisma.taxaCondominial.findMany({
          where: { unidade: { condominioId } },
          select: { unidadeId: true, competencia: true },
        })
      ).map((t) => `${t.unidadeId}|${t.competencia}`),
    );

    const recusadas: LinhaRecusada[] = [];
    const validas: Array<LinhaBruta & { unidadeId: string }> = [];
    const vistasNoArquivo = new Set<string>();
    for (const l of linhas) {
      const recusar = (motivo: string) =>
        recusadas.push({ linha: l.linha, unidade: l.unidade, competencia: l.competencia, motivo });
      const r = linhaImportacaoSchema.safeParse(l);
      if (!r.success) {
        recusar(r.error.issues[0].message);
        continue;
      }
      const unidadeId = unidades.get(r.data.unidade);
      if (!unidadeId) {
        recusar(`unidade ${r.data.unidade} não existe`);
        continue;
      }
      if (r.data.vencimento >= hoje) {
        recusar('taxa ainda não vencida');
        continue;
      }
      if (Number(r.data.valor) <= 0) {
        recusar('valor deve ser maior que zero');
        continue;
      }
      const chave = `${unidadeId}|${r.data.competencia}`;
      if (vistasNoArquivo.has(chave)) {
        recusar(`competência ${rotuloCompetencia(r.data.competencia)} repetida na planilha`);
        continue;
      }
      vistasNoArquivo.add(chave);
      if (jaRegistradas.has(chave)) {
        recusar(`taxa de ${rotuloCompetencia(r.data.competencia)} já registrada`);
        continue;
      }
      validas.push({ ...l, ...r.data, unidadeId });
    }

    const porUnidade = new Map<string, typeof validas>();
    for (const v of validas) porUnidade.set(v.unidadeId, [...(porUnidade.get(v.unidadeId) ?? []), v]);

    let cobrancasAbertas = 0;
    let cobrancasAtualizadas = 0;
    const importacao = await this.prisma.$transaction(
      async (tx) => {
        const arq = await tx.arquivo.create({
          data: {
            nome: arquivo.originalname,
            tipo: 'PLANILHA',
            mime: arquivo.mimetype || 'application/octet-stream',
            tamanho: arquivo.size,
            storage: 'PG',
            conteudo: arquivo.buffer,
          },
        });
        const imp = await tx.importacao.create({
          data: { condominioId, arquivoId: arq.id, usuarioId: ator.usuarioId ?? null, resumo: {} },
        });

        for (const [unidadeId, taxas] of porUnidade) {
          const ativa = await tx.cobranca.findFirst({
            where: { unidadeId, situacao: { notIn: ['QUITADA', 'ENCERRADA'] } },
            select: { id: true },
          });
          let cobrancaId: string;
          if (ativa) {
            cobrancaId = ativa.id;
            cobrancasAtualizadas++;
          } else {
            cobrancaId = await this.estados.abrir(tx, {
              unidadeId,
              dataAbertura: paraDate(hoje),
              ator,
              descricao: 'Cobrança aberta por importação de planilha',
            });
            cobrancasAbertas++;
          }
          for (const t of taxas.sort((a, b) => a.competencia.localeCompare(b.competencia))) {
            await tx.taxaCondominial.create({
              data: {
                unidadeId,
                cobrancaId,
                competencia: t.competencia,
                vencimento: paraDate(t.vencimento),
                valorOriginal: t.valor,
                importacaoId: imp.id,
              },
            });
            await this.auditoria.registrar(tx, {
              cobrancaId,
              ator,
              tipo: 'TAXA_REGISTRADA',
              descricao: `Taxa de ${rotuloCompetencia(t.competencia)} registrada por importação (${brl(t.valor)})`,
            });
          }
          await this.calculo.recalcular(tx, cobrancaId);
        }
        return imp;
      },
      { timeout: 120_000 },
    );

    const resumo: ResumoImportacao = {
      importacaoId: importacao.id,
      linhasLidas: linhas.length,
      taxasRegistradas: validas.length,
      cobrancasAbertas,
      cobrancasAtualizadas,
      recusadas,
    };
    await this.prisma.importacao.update({
      where: { id: importacao.id },
      data: { resumo: { ...resumo, recusadas: recusadas.map((r) => ({ ...r })) } },
    });
    return resumo;
  }
}
