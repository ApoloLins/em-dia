import { Injectable } from '@nestjs/common';
import { Prisma, SituacaoCobranca } from '@prisma/client';
import { mascararCpf, mascararEmail, mascararTelefone, SITUACOES } from '@emdia/shared';
import { z } from 'zod';
import { CalculoService } from '../calculo/calculo.service';
import { deDate } from '../comum/datas-db';
import { naoEncontrado } from '../comum/erros';
import { PrismaService } from '../prisma/prisma.service';
import { SessaoUsuario } from '../auth/sessao';

export const filtroCobrancasSchema = z.object({
  situacao: z.enum(['todas', ...SITUACOES] as [string, ...string[]]).default('todas'),
  busca: z.string().trim().max(60).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamanho: z.coerce.number().int().min(1).max(100).default(50),
});
export type FiltroCobrancas = z.infer<typeof filtroCobrancasSchema>;

@Injectable()
export class CobrancasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calculo: CalculoService,
  ) {}

  /** TL02: uma cobrança por unidade em atraso, com filtro por situação e paginação (RNF01). */
  async listar(sessao: SessaoUsuario, f: FiltroCobrancas) {
    const base: Prisma.CobrancaWhereInput = { unidade: { condominioId: sessao.condominioId } };
    const where: Prisma.CobrancaWhereInput = {
      ...base,
      ...(f.situacao !== 'todas' ? { situacao: f.situacao as SituacaoCobranca } : {}),
      ...(f.busca
        ? {
            OR: [
              { unidade: { codigo: { contains: f.busca.toUpperCase() } } },
              { unidade: { condominos: { some: { nome: { contains: f.busca, mode: 'insensitive' } } } } },
            ],
          }
        : {}),
    };
    const [itens, total, porSituacao] = await Promise.all([
      this.prisma.cobranca.findMany({
        where,
        orderBy: [{ unidade: { codigo: 'asc' } }],
        skip: (f.pagina - 1) * f.tamanho,
        take: f.tamanho,
        select: {
          id: true,
          situacao: true,
          valorAtualizado: true,
          calculoProvisorio: true,
          ultimaAcao: true,
          unidade: {
            select: {
              codigo: true,
              condominos: { where: { titular: true }, select: { nome: true }, take: 1 },
            },
          },
          _count: { select: { taxas: true } },
        },
      }),
      this.prisma.cobranca.count({ where }),
      this.prisma.cobranca.groupBy({ by: ['situacao'], where: base, _count: { _all: true } }),
    ]);
    return {
      itens: itens.map((c) => ({
        id: c.id,
        unidade: c.unidade.codigo,
        condomino: c.unidade.condominos[0]?.nome ?? '',
        situacao: c.situacao,
        taxas: c._count.taxas,
        valorAtualizado: c.valorAtualizado.toFixed(2),
        calculoProvisorio: c.calculoProvisorio,
        ultimaAcao: c.ultimaAcao ?? '',
      })),
      total,
      pagina: f.pagina,
      tamanho: f.tamanho,
      porSituacao: Object.fromEntries(porSituacao.map((g) => [g.situacao, g._count._all])),
    };
  }

  /** TL03: detalhe com memória de cálculo, linha do tempo, parcelas e contatos. */
  async detalhe(sessao: SessaoUsuario, idOuCodigo: string) {
    const c = await this.prisma.cobranca.findFirst({
      where: {
        unidade: { condominioId: sessao.condominioId },
        OR: [
          { id: idOuCodigo },
          { unidade: { codigo: idOuCodigo.toUpperCase() }, situacao: { notIn: ['QUITADA', 'ENCERRADA'] } },
        ],
      },
      orderBy: { criadoEm: 'desc' },
      include: {
        unidade: { include: { condominos: { where: { titular: true }, take: 1 } } },
        eventos: { orderBy: { dataHora: 'asc' } },
        notificacoes: { orderBy: { dataEnvio: 'asc' } },
        propostas: { orderBy: { criadaEm: 'desc' }, include: { parcelas: { orderBy: { numero: 'asc' } } } },
        pagamentos: { orderBy: { data: 'asc' } },
        andamentos: { orderBy: { data: 'asc' } },
        advogado: { select: { nome: true } },
      },
    });
    if (!c) throw naoEncontrado('Cobrança');
    const memoria = await this.calculo.memoria(c.id);
    const cond = c.unidade.condominos[0];
    // D06, item 9: e-mail e telefone completos só para a administradora; mascarados para os demais.
    const veContato = sessao.perfil === 'ADMINISTRADORA';
    return {
      id: c.id,
      unidade: c.unidade.codigo,
      situacao: c.situacao,
      dataAbertura: deDate(c.dataAbertura),
      ultimaAcao: c.ultimaAcao,
      advogado: c.advogado?.nome ?? null,
      numeroProcesso: c.numeroProcesso,
      condomino: cond
        ? {
            nome: cond.nome,
            cpf: mascararCpf(cond.cpf),
            email: veContato ? cond.email : mascararEmail(cond.email),
            telefone: veContato ? cond.telefone : mascararTelefone(cond.telefone),
          }
        : null,
      cienciaRegistrada: c.notificacoes.some((n) => n.tipo === 'FORMAL' && n.dataCiencia),
      memoria,
      eventos: c.eventos.map((e) => ({
        dataHora: e.dataHora.toISOString(),
        tipo: e.tipo,
        descricao: e.descricao,
        usuario: e.usuario,
        estadoAnterior: e.estadoAnterior,
        estadoNovo: e.estadoNovo,
      })),
      notificacoes: c.notificacoes.map((n) => ({
        id: n.id,
        tipo: n.tipo,
        canal: n.canal,
        dataEnvio: n.dataEnvio.toISOString(),
        dataCiencia: n.dataCiencia?.toISOString() ?? null,
      })),
      propostas: c.propostas.map((p) => ({
        id: p.id,
        situacao: p.situacao,
        valorDebito: p.valorDebito.toFixed(2),
        percentualEntrada: p.percentualEntrada.toFixed(4),
        valorEntrada: p.valorEntrada.toFixed(2),
        numeroParcelas: p.numeroParcelas,
        valorParcela: p.valorParcela.toFixed(2),
        dataEntrada: deDate(p.dataEntrada),
        criadaEm: p.criadaEm.toISOString(),
        prazoResposta: deDate(p.prazoResposta),
        motivoRecusa: p.motivoRecusa,
        parcelas: p.parcelas.map((x) => ({
          id: x.id,
          numero: x.numero,
          vencimento: deDate(x.vencimento),
          valor: x.valor.toFixed(2),
          situacao: x.situacao,
          pagaEm: x.pagaEm ? deDate(x.pagaEm) : null,
        })),
      })),
      pagamentos: c.pagamentos.map((p) => ({
        id: p.id,
        data: deDate(p.data),
        valor: p.valor.toFixed(2),
        forma: p.forma,
        parcelaId: p.parcelaId,
      })),
      andamentos: c.andamentos.map((a) => ({
        data: deDate(a.data),
        tipo: a.tipo,
        descricao: a.descricao,
        numeroProcesso: a.numeroProcesso,
      })),
    };
  }
}
