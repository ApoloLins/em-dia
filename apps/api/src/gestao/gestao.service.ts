import { Injectable } from '@nestjs/common';
import { brl, D, formatarData, mascararCpf, rotuloCompetencia, SITUACOES_ATIVAS } from '@emdia/shared';
import { CalculoService } from '../calculo/calculo.service';
import { CobrancaEstadoService } from '../cobrancas/cobranca-estado.service';
import { deDate, paraDate } from '../comum/datas-db';
import { conflito, invalido, naoEncontrado } from '../comum/erros';
import { Relogio } from '../comum/relogio';
import { Ator } from '../comum/tipos';
import { gerarPdf, LinhaPdf } from '../dossie/pdf';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { PrismaService } from '../prisma/prisma.service';

const TIPOS_ANDAMENTO = [
  'AJUIZAMENTO',
  'CITACAO',
  'ACORDO_JUDICIAL',
  'QUITACAO',
  'EXTINCAO',
  'OUTRO',
] as const;

/** Indicadores (US10), dossiê e encaminhamento (US08), área do advogado (US09) e caixa de saída. */
@Injectable()
export class GestaoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly estados: CobrancaEstadoService,
    private readonly calculo: CalculoService,
    private readonly relogio: Relogio,
    private readonly notificacoes: NotificacoesService,
  ) {}

  /** RGN02: ciência registrada + taxa mais antiga ≥ 90 dias (ou acordo descumprido). */
  private async aptidao(cobrancaId: string) {
    const c = await this.prisma.cobranca.findUniqueOrThrow({
      where: { id: cobrancaId },
      include: {
        notificacoes: { where: { tipo: 'FORMAL' } },
        taxas: { orderBy: { vencimento: 'asc' }, take: 1 },
      },
    });
    const ciencia = c.notificacoes.some((n) => n.dataCiencia);
    const dias = c.taxas[0]
      ? Math.max(
          0,
          Math.round((paraDate(this.relogio.hoje()).getTime() - c.taxas[0].vencimento.getTime()) / 864e5),
        )
      : 0;
    const apta =
      c.situacao === 'ACORDO_DESCUMPRIDO' || (c.situacao === 'NOTIFICADA' && ciencia && dias >= 90);
    return { c, ciencia, dias, apta };
  }

  /** TL01 · painel de inadimplência (US10). */
  async indicadores(condominioId: string) {
    const hoje = this.relogio.hoje();
    const [unidades, ativas, propostas] = await Promise.all([
      this.prisma.unidade.count({ where: { condominioId } }),
      this.prisma.cobranca.findMany({
        where: { unidade: { condominioId }, situacao: { in: SITUACOES_ATIVAS } },
        include: {
          unidade: { include: { condominos: { where: { titular: true }, take: 1 } } },
          taxas: { orderBy: { vencimento: 'asc' }, take: 1 },
          notificacoes: { where: { tipo: 'FORMAL' } },
          _count: { select: { taxas: true } },
        },
      }),
      this.prisma.propostaAcordo.findMany({
        where: { situacao: 'PENDENTE', cobranca: { unidade: { condominioId } } },
        include: {
          cobranca: {
            include: { unidade: { include: { condominos: { where: { titular: true }, take: 1 } } } },
          },
        },
        orderBy: { criadaEm: 'asc' },
      }),
    ]);
    const dias = (d: Date) => Math.round((paraDate(hoje).getTime() - d.getTime()) / 864e5);
    const total = ativas.reduce((a, c) => a.plus(c.valorAtualizado.toString()), new D(0));
    const faixas = { ate60: 0, ate90: 0, mais90: 0 };
    const distribuicao: Record<string, number> = {};
    const aptas: { id: string; unidade: string; condomino: string; descricao: string }[] = [];
    for (const c of ativas) {
      distribuicao[c.situacao] = (distribuicao[c.situacao] ?? 0) + 1;
      const d = c.taxas[0] ? dias(c.taxas[0].vencimento) : 0;
      if (d > 90) faixas.mais90++;
      else if (d > 60) faixas.ate90++;
      else faixas.ate60++;
      const ciencia = c.notificacoes.some((n) => n.dataCiencia);
      const nome = c.unidade.condominos[0]?.nome ?? '';
      if (c.situacao === 'ACORDO_DESCUMPRIDO')
        aptas.push({
          id: c.id,
          unidade: c.unidade.codigo,
          condomino: nome,
          descricao: `Acordo descumprido · ${c.ultimaAcao ?? ''}`,
        });
      else if (c.situacao === 'NOTIFICADA' && ciencia && d >= 90)
        aptas.push({
          id: c.id,
          unidade: c.unidade.codigo,
          condomino: nome,
          descricao: `${c._count.taxas} taxas · ${d} dias · notificada com ciência`,
        });
    }
    return {
      dataCalculo: hoje,
      unidades,
      inadimplentes: ativas.length,
      percentualInadimplencia: unidades
        ? new D(ativas.length).div(unidades).times(100).toDecimalPlaces(1).toNumber()
        : 0,
      totalAReceber: total.toFixed(2),
      faixas,
      distribuicao,
      propostas: propostas.map((p) => ({
        id: p.id,
        unidade: p.cobranca.unidade.codigo,
        condomino: p.cobranca.unidade.condominos[0]?.nome ?? '',
        percentualEntrada: new D(p.percentualEntrada.toString()).times(100).toNumber(),
        numeroParcelas: p.numeroParcelas,
        criadaEm: p.criadaEm.toISOString(),
        prazoResposta: deDate(p.prazoResposta),
        prazoVencido: deDate(p.prazoResposta) < hoje,
      })),
      aptas,
    };
  }

  /** TL07 · candidatas ao encaminhamento, com a conferência do dossiê. */
  async previaEncaminhamento(condominioId: string) {
    const cs = await this.prisma.cobranca.findMany({
      where: {
        unidade: { condominioId },
        situacao: { in: ['EM_ABERTO', 'NOTIFICADA', 'ACORDO_DESCUMPRIDO'] },
      },
      include: {
        unidade: { include: { condominos: { where: { titular: true }, take: 1 } } },
        _count: { select: { taxas: true } },
      },
      orderBy: { unidade: { codigo: 'asc' } },
    });
    const cond = await this.prisma.condominio.findUniqueOrThrow({ where: { id: condominioId } });
    const advogados = await this.prisma.usuario.findMany({
      where: { condominioId, perfil: 'ADVOGADO' },
      select: { id: true, nome: true, oab: true },
    });
    const out = [];
    for (const c of cs) {
      const a = await this.aptidao(c.id);
      out.push({
        id: c.id,
        unidade: c.unidade.codigo,
        condomino: c.unidade.condominos[0]?.nome ?? '',
        situacao: c.situacao,
        taxas: c._count.taxas,
        diasMaisAntiga: a.dias,
        valorAtualizado: c.valorAtualizado.toFixed(2),
        cienciaRegistrada: a.ciencia,
        apta: a.apta,
        documentos: [
          { nome: 'Memória de cálculo atualizada', ok: true },
          { nome: 'Convenção do condomínio', ok: true },
          { nome: 'Ata da assembleia que aprovou o orçamento', ok: true },
          {
            nome: 'Notificação formal com ciência registrada',
            ok: a.ciencia || c.situacao === 'ACORDO_DESCUMPRIDO',
          },
          { nome: 'Cadastro do devedor e da unidade', ok: true },
        ],
      });
    }
    return { cobrancas: out, advogados, condominio: cond.nome };
  }

  /** UC08 · encaminhar: RGN02 pela máquina de estados, dossiê em PDF e aviso ao advogado (CA08.1, CA08.2). */
  async encaminhar(condominioId: string, cobrancaId: string, advogadoId: string | undefined, ator: Ator) {
    const a = await this.aptidao(cobrancaId);
    const unidade = await this.prisma.unidade.findFirst({
      where: { id: a.c.unidadeId, condominioId },
      include: { condominos: { where: { titular: true }, take: 1 }, condominio: true },
    });
    if (!unidade) throw naoEncontrado('Cobrança');
    const advogado = await this.prisma.usuario.findFirst({
      where: { condominioId, perfil: 'ADVOGADO', ...(advogadoId ? { id: advogadoId } : {}) },
    });
    if (!advogado) throw invalido('SEM_ADVOGADO', 'Cadastre um advogado para o condomínio.');
    const m = await this.calculo.memoria(cobrancaId);
    const notifs = await this.prisma.notificacao.findMany({
      where: { cobrancaId },
      orderBy: { dataEnvio: 'asc' },
    });
    const ano = this.relogio.hoje().slice(0, 4);
    const seq = (await this.prisma.dossie.count()) + 1;
    const protocolo = `EMD-${ano}-${String(seq).padStart(4, '0')}`;
    const cond = unidade.condominos[0];
    const linhas: LinhaPdf[] = [
      { texto: `Dossiê de cobrança · protocolo ${protocolo}`, negrito: true, tamanho: 15 },
      {
        texto: `${unidade.condominio.nome} · unidade ${unidade.codigo} · gerado em ${formatarData(this.relogio.hoje())}`,
      },
      { texto: '' },
      { texto: '1. Cadastro do devedor', negrito: true },
      { texto: `Nome: ${cond?.nome ?? ''} · CPF: ${mascararCpf(cond?.cpf)} · Unidade: ${unidade.codigo}` },
      { texto: '' },
      {
        texto: `2. Memória de cálculo em ${formatarData(m.dataCalculo)} (art. 1.336, § 1º, do CC)`,
        negrito: true,
      },
      { texto: 'Competência   Dias   Valor   Correção   Multa   Juros   Total' },
      ...m.taxas.map((t) => ({
        texto: `${rotuloCompetencia(t.competencia)}   ${t.dias}   ${brl(t.valor)}   ${brl(t.correcao)}   ${brl(t.multa)}   ${brl(t.juros)}   ${brl(t.total)}`,
      })),
      {
        texto: `Débito atualizado: ${brl(m.total)} · pagamentos: ${brl(m.totalPago)} · saldo: ${brl(m.saldo)}`,
        negrito: true,
      },
      { texto: '' },
      { texto: '3. Convenção do condomínio', negrito: true },
      {
        texto: `Multa de 2%, juros de 1% ao mês pro rata die e correção pelo ${unidade.condominio.indiceCorrecao}.`,
      },
      { texto: '' },
      { texto: '4. Ata da assembleia que aprovou o orçamento', negrito: true },
      { texto: 'Taxa condominial de R$ 430,00 com vencimento no dia 10 (documento anexado no cadastro).' },
      { texto: '' },
      { texto: '5. Notificações e ciência', negrito: true },
      ...notifs.map((n) => ({
        texto: `${n.tipo === 'FORMAL' ? 'Notificação formal' : 'Lembrete'} por ${n.canal} em ${n.dataEnvio.toLocaleString('pt-BR', { timeZone: 'America/Recife' })}${n.dataCiencia ? ` · ciência em ${n.dataCiencia.toLocaleString('pt-BR', { timeZone: 'America/Recife' })}` : ''}`,
      })),
    ];
    const pdf = gerarPdf(linhas);
    await this.prisma.$transaction(async (tx) => {
      await this.estados.transitar(tx, {
        cobrancaId,
        evento: 'ENCAMINHAR',
        contexto: { cienciaRegistrada: a.ciencia, atrasoDias: a.dias },
        ator,
        descricao: `Encaminhada ao advogado ${advogado.nome} com dossiê (protocolo ${protocolo})`,
        ultimaAcao: `Encaminhada ao advogado em ${formatarData(this.relogio.hoje()).slice(0, 5)}`,
      });
      const arq = await tx.arquivo.create({
        data: {
          nome: `dossie_${unidade.codigo}.pdf`,
          tipo: 'DOSSIE',
          mime: 'application/pdf',
          tamanho: pdf.length,
          conteudo: pdf,
        },
      });
      await tx.dossie.create({ data: { cobrancaId, protocolo, arquivoId: arq.id } });
      await tx.cobranca.update({
        where: { id: cobrancaId },
        data: { advogadoId: advogado.id, encaminhadaEm: new Date() },
      });
      await this.notificacoes.enviar(tx, {
        destinatario: advogado.email,
        assunto: `Em Dia · novo caso ${unidade.codigo} (protocolo ${protocolo})`,
        corpo: `O ${unidade.condominio.nome} encaminhou a cobrança da unidade ${unidade.codigo}. O dossiê está disponível na Carteira judicial.`,
        cobrancaId,
      });
    });
    return { protocolo, situacao: 'JUDICIALIZADA' };
  }

  /** TL08 · casos encaminhados ao advogado logado (somente os dele). */
  async casos(advogadoId: string) {
    const cs = await this.prisma.cobranca.findMany({
      where: { advogadoId },
      include: {
        unidade: { include: { condominos: { where: { titular: true }, take: 1 } } },
        dossie: true,
        andamentos: { orderBy: { data: 'asc' } },
      },
      orderBy: { encaminhadaEm: 'desc' },
    });
    return cs.map((c) => ({
      id: c.id,
      unidade: c.unidade.codigo,
      devedor: c.unidade.condominos[0]?.nome ?? '',
      situacao: c.situacao,
      encaminhadaEm: c.encaminhadaEm?.toISOString() ?? null,
      recebidaEm: c.recebidaEm?.toISOString() ?? null,
      valorAtualizado: c.valorAtualizado.toFixed(2),
      dossie: c.dossie ? { id: c.dossie.id, protocolo: c.dossie.protocolo } : null,
      andamentos: c.andamentos.map((a) => ({ data: deDate(a.data), tipo: a.tipo, descricao: a.descricao })),
    }));
  }

  async arquivoDossie(advogadoId: string | null, condominioId: string, dossieId: string) {
    const d = await this.prisma.dossie.findFirst({
      where: { id: dossieId, cobranca: { unidade: { condominioId }, ...(advogadoId ? { advogadoId } : {}) } },
      include: { arquivo: true },
    });
    if (!d || !d.arquivo.conteudo) throw naoEncontrado('Dossiê');
    return { nome: d.arquivo.nome, conteudo: Buffer.from(d.arquivo.conteudo) };
  }

  /** UC09 · andamento judicial; Quitação e Extinção mudam a situação (só o advogado, RGN05). */
  async andamento(
    advogadoId: string,
    cobrancaId: string,
    b: { tipo: string; data: string; descricao: string },
    ator: Ator,
  ) {
    const c = await this.prisma.cobranca.findFirst({ where: { id: cobrancaId, advogadoId } });
    if (!c) throw naoEncontrado('Caso');
    if (!TIPOS_ANDAMENTO.includes(b.tipo as (typeof TIPOS_ANDAMENTO)[number]))
      throw invalido('TIPO', 'Tipo de andamento inválido.');
    if (!b.descricao?.trim())
      throw invalido('DESCRICAO', 'Descreva o andamento ou informe o número do processo.');
    const processo = b.descricao.match(/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/)?.[0];
    await this.prisma.$transaction(async (tx) => {
      await tx.andamentoJudicial.create({
        data: {
          cobrancaId,
          data: paraDate(b.data),
          tipo: b.tipo as (typeof TIPOS_ANDAMENTO)[number],
          descricao: b.descricao.trim(),
          numeroProcesso: processo,
          registradoPorId: advogadoId,
        },
      });
      if (b.tipo === 'QUITACAO' || b.tipo === 'EXTINCAO') {
        await this.estados.transitar(tx, {
          cobrancaId,
          evento: b.tipo === 'QUITACAO' ? 'REGISTRAR_QUITACAO' : 'EXTINGUIR',
          contexto: { perfil: 'ADVOGADO' },
          ator,
          descricao: `${b.tipo === 'QUITACAO' ? 'Quitação judicial registrada' : 'Ação extinta sem pagamento'}: ${b.descricao.trim()}`,
          ultimaAcao:
            b.tipo === 'QUITACAO'
              ? `Quitada em juízo em ${formatarData(b.data).slice(0, 5)}`
              : `Encerrada em ${formatarData(b.data).slice(0, 5)}`,
        });
        await this.calculo.recalcular(tx, cobrancaId);
      } else {
        await tx.eventoHistorico.create({
          data: {
            cobrancaId,
            usuario: ator.descricao,
            usuarioId: ator.usuarioId ?? null,
            tipo: 'ANDAMENTO_JUDICIAL',
            descricao: b.descricao.trim(),
          },
        });
        await tx.cobranca.update({
          where: { id: cobrancaId },
          data: {
            ultimaAcao: `Andamento judicial em ${formatarData(b.data).slice(0, 5)}`,
            ...(processo ? { numeroProcesso: processo } : {}),
          },
        });
      }
    });
    return { ok: true };
  }

  async confirmarRecebimento(advogadoId: string, cobrancaId: string, ator: Ator) {
    const c = await this.prisma.cobranca.findFirst({ where: { id: cobrancaId, advogadoId } });
    if (!c) throw naoEncontrado('Caso');
    if (c.recebidaEm) throw conflito('JA_RECEBIDO', 'O recebimento já foi confirmado.');
    await this.prisma.$transaction(async (tx) => {
      await tx.cobranca.update({ where: { id: cobrancaId }, data: { recebidaEm: new Date() } });
      await tx.andamentoJudicial.create({
        data: {
          cobrancaId,
          data: paraDate(this.relogio.hoje()),
          tipo: 'RECEBIMENTO',
          descricao: 'Recebimento do dossiê confirmado pelo escritório.',
          registradoPorId: advogadoId,
        },
      });
      await tx.eventoHistorico.create({
        data: {
          cobrancaId,
          usuario: ator.descricao,
          usuarioId: ator.usuarioId ?? null,
          tipo: 'RECEBIMENTO_CONFIRMADO',
          descricao: 'Advogado confirmou o recebimento do dossiê',
        },
      });
    });
    return { ok: true };
  }

  async caixaDeSaida(condominioId: string) {
    const ms = await this.prisma.caixaDeSaida.findMany({
      where: { OR: [{ cobranca: { unidade: { condominioId } } }, { cobrancaId: null }] },
      orderBy: { criadoEm: 'desc' },
      take: 50,
    });
    return ms.map((m) => ({
      id: m.id,
      canal: m.canal,
      destinatario: m.destinatario,
      assunto: m.assunto,
      corpo: m.corpo,
      link: m.link,
      status: m.status,
      criadoEm: m.criadoEm.toISOString(),
    }));
  }
}
