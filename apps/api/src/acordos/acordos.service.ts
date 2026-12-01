import { Injectable } from '@nestjs/common';
import { brl, cobreDebito, D, formatarData, simularAcordo, somarDiasUteis } from '@emdia/shared';
import { z } from 'zod';
import { CalculoService } from '../calculo/calculo.service';
import { CobrancaEstadoService } from '../cobrancas/cobranca-estado.service';
import { deDate, paraDate } from '../comum/datas-db';
import { conflito, invalido, naoEncontrado } from '../comum/erros';
import { Relogio } from '../comum/relogio';
import { Ator } from '../comum/tipos';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { PrismaService } from '../prisma/prisma.service';

export const propostaSchema = z.object({
  percentualEntrada: z.coerce.number().min(0).max(100),
  numeroParcelas: z.coerce.number().int().min(0).max(60),
  dataEntrada: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data da entrada inválida.'),
});
export type PropostaInput = z.infer<typeof propostaSchema>;

export const recusaSchema = z.object({ motivo: z.string().optional().default('') });

export const pagamentoSchema = z.object({
  valor: z.coerce.number().positive('Informe um valor maior que zero.'),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.'),
  forma: z.enum(['BOLETO', 'PIX', 'DEPOSITO']).default('BOLETO'),
  parcelaId: z.string().optional(),
});
export type PagamentoInput = z.infer<typeof pagamentoSchema>;

/** Acordos (RGN03, RGN04) e pagamentos (RGN05). */
@Injectable()
export class AcordosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly estados: CobrancaEstadoService,
    private readonly calculo: CalculoService,
    private readonly relogio: Relogio,
    private readonly notificacoes: NotificacoesService,
  ) {}

  private async parametros(condominioId: string) {
    const c = await this.prisma.condominio.findUniqueOrThrow({ where: { id: condominioId } });
    return {
      entradaMinima: c.entradaMinima.toString(),
      maxParcelas: c.maxParcelas,
      parcelaMinima: c.parcelaMinima.toString(),
      prazo: c.prazoRespostaDiasUteis,
    };
  }

  /** UC05 · condômino propõe acordo (CA05.1, CA05.2, CA05.3). */
  async propor(unidadeId: string, condominioId: string, codigo: string, p: PropostaInput) {
    const cob = await this.prisma.cobranca.findFirst({
      where: { unidadeId, situacao: { notIn: ['QUITADA', 'ENCERRADA'] } },
    });
    if (!cob) throw naoEncontrado('Débito em aberto');
    if (cob.situacao === 'EM_NEGOCIACAO')
      throw conflito(
        'PROPOSTA_PENDENTE',
        'Você já tem uma proposta aguardando a decisão do síndico. Aguarde a resposta antes de enviar outra.',
      );
    const hoje = this.relogio.hoje();
    const m = await this.calculo.memoria(cob.id);
    const params = await this.parametros(condominioId);
    const sim = simularAcordo(
      {
        debito: m.saldo,
        percentualEntrada: new D(p.percentualEntrada).div(100),
        numeroParcelas: p.numeroParcelas,
        dataEntrada: p.dataEntrada,
      },
      params,
      hoje,
    );
    if (!sim.valida)
      throw invalido('RGN03', sim.violacoes.map((v) => v.mensagem).join(' '), { violacoes: sim.violacoes });
    const ator: Ator = { descricao: `Condômino da unidade ${codigo}`, perfil: 'CONDOMINO' };
    const prazo = somarDiasUteis(hoje, params.prazo);
    const proposta = await this.prisma.$transaction(async (tx) => {
      const criada = await tx.propostaAcordo.create({
        data: {
          cobrancaId: cob.id,
          valorDebito: sim.debito,
          percentualEntrada: sim.percentualEntrada,
          valorEntrada: sim.valorEntrada,
          numeroParcelas: sim.numeroParcelas,
          valorParcela: sim.valorParcela,
          valorUltimaParcela: sim.valorUltimaParcela,
          competencias: m.taxas.map((t) => t.competencia),
          dataEntrada: paraDate(p.dataEntrada),
          prazoResposta: paraDate(prazo),
        },
      });
      await this.estados.transitar(tx, {
        cobrancaId: cob.id,
        evento: 'PROPOR_ACORDO',
        contexto: { dentroLimites: true },
        ator,
        descricao: `Proposta de acordo recebida · entrada de ${p.percentualEntrada}% + ${sim.numeroParcelas} parcelas`,
        ultimaAcao: `Proposta de acordo em ${formatarData(hoje).slice(0, 5)}`,
      });
      return criada;
    });
    return { id: proposta.id, ...sim, prazoResposta: prazo };
  }

  async listar(condominioId: string, situacao?: string) {
    const hoje = this.relogio.hoje();
    const ps = await this.prisma.propostaAcordo.findMany({
      where: {
        cobranca: { unidade: { condominioId } },
        ...(situacao ? { situacao: situacao as 'PENDENTE' } : {}),
      },
      orderBy: { criadaEm: 'asc' },
      include: {
        cobranca: {
          include: { unidade: { include: { condominos: { where: { titular: true }, take: 1 } } } },
        },
      },
    });
    return ps.map((p) => ({
      id: p.id,
      unidade: p.cobranca.unidade.codigo,
      condomino: p.cobranca.unidade.condominos[0]?.nome ?? '',
      situacao: p.situacao,
      percentualEntrada: new D(p.percentualEntrada.toString()).times(100).toNumber(),
      numeroParcelas: p.numeroParcelas,
      criadaEm: p.criadaEm.toISOString(),
      prazoResposta: deDate(p.prazoResposta),
      // CA06.3: proposta sem resposta no prazo de 5 dias úteis aparece destacada
      prazoVencido: p.situacao === 'PENDENTE' && deDate(p.prazoResposta) < hoje,
    }));
  }

  /** TL06 · proposta com a conferência das regras (RGN03) e o histórico do condômino. */
  async detalhe(condominioId: string, id: string) {
    const p = await this.prisma.propostaAcordo.findFirst({
      where: { id, cobranca: { unidade: { condominioId } } },
      include: {
        parcelas: { orderBy: { numero: 'asc' } },
        cobranca: {
          include: {
            unidade: { include: { condominos: { where: { titular: true }, take: 1 } } },
            notificacoes: { where: { tipo: 'FORMAL' } },
            propostas: true,
          },
        },
      },
    });
    if (!p) throw naoEncontrado('Proposta');
    const params = await this.parametros(condominioId);
    const debito = p.valorDebito.toString();
    const minimo = new D(debito).times(params.entradaMinima).toDecimalPlaces(2);
    const ciencia = p.cobranca.notificacoes.find((n) => n.dataCiencia)?.dataCiencia ?? null;
    return {
      id: p.id,
      cobrancaId: p.cobrancaId,
      unidade: p.cobranca.unidade.codigo,
      condomino: p.cobranca.unidade.condominos[0]?.nome ?? '',
      situacao: p.situacao,
      valorDebito: debito,
      valorEntrada: p.valorEntrada.toFixed(2),
      dataEntrada: deDate(p.dataEntrada),
      numeroParcelas: p.numeroParcelas,
      valorParcela: p.valorParcela.toFixed(2),
      competencias: p.competencias,
      criadaEm: p.criadaEm.toISOString(),
      prazoResposta: deDate(p.prazoResposta),
      motivoRecusa: p.motivoRecusa,
      regras: [
        {
          ok: new D(p.valorEntrada.toString()).gte(minimo),
          texto: `Entrada de ${brl(p.valorEntrada.toString())} (mínimo ${new D(params.entradaMinima).times(100).toString()}%: ${brl(minimo)})`,
        },
        {
          ok: p.numeroParcelas <= params.maxParcelas,
          texto: `${p.numeroParcelas} parcelas (máximo ${params.maxParcelas})`,
        },
        {
          ok: new D(p.valorParcela.toString()).gte(params.parcelaMinima),
          texto: `Parcela de ${brl(p.valorParcela.toString())} (mínimo ${brl(params.parcelaMinima)})`,
        },
      ],
      historico: {
        acordosAnteriores: p.cobranca.propostas.filter((x) => x.id !== p.id && x.situacao === 'APROVADA')
          .length,
        cienciaEm: ciencia ? ciencia.toISOString() : null,
      },
      parcelas: p.parcelas.map((x) => ({
        numero: x.numero,
        vencimento: deDate(x.vencimento),
        valor: x.valor.toFixed(2),
        situacao: x.situacao,
      })),
    };
  }

  private async contato(cobrancaId: string) {
    const c = await this.prisma.cobranca.findUniqueOrThrow({
      where: { id: cobrancaId },
      include: { unidade: { include: { condominos: { where: { titular: true }, take: 1 } } } },
    });
    const cond = c.unidade.condominos[0];
    return { codigo: c.unidade.codigo, destino: cond?.telefone ?? cond?.email ?? c.unidade.codigo };
  }

  /** UC06 · aprovar: gera as parcelas e avisa o condômino (CA06.1). */
  async aprovar(condominioId: string, id: string, ator: Ator) {
    const p = await this.detalhe(condominioId, id);
    if (p.situacao !== 'PENDENTE') throw conflito('PROPOSTA_DECIDIDA', 'Esta proposta já foi decidida.');
    const sim = simularAcordo(
      {
        debito: p.valorDebito,
        percentualEntrada: new D(p.valorEntrada).div(p.valorDebito),
        numeroParcelas: p.numeroParcelas,
        dataEntrada: p.dataEntrada,
      },
      { entradaMinima: 0, maxParcelas: 999, parcelaMinima: 0 },
    );
    const proposta = await this.prisma.propostaAcordo.findUniqueOrThrow({ where: { id } });
    const { codigo, destino } = await this.contato(p.cobrancaId);
    await this.prisma.$transaction(async (tx) => {
      await this.estados.transitar(tx, {
        cobrancaId: p.cobrancaId,
        evento: 'APROVAR',
        ator,
        descricao: `Acordo aprovado pela síndica · ${p.numeroParcelas} parcelas geradas`,
        ultimaAcao: `Acordo aprovado em ${formatarData(this.relogio.hoje()).slice(0, 5)}`,
      });
      await tx.propostaAcordo.update({
        where: { id },
        data: { situacao: 'APROVADA', decididaEm: new Date(), decididaPorId: ator.usuarioId ?? null },
      });
      const valores = sim.parcelas.map((x, i) =>
        i === 0
          ? proposta.valorEntrada.toFixed(2)
          : i === sim.parcelas.length - 1
            ? proposta.valorUltimaParcela.toFixed(2)
            : proposta.valorParcela.toFixed(2),
      );
      await tx.parcela.createMany({
        data: sim.parcelas.map((x, i) => ({
          propostaId: id,
          numero: x.numero,
          vencimento: paraDate(x.vencimento),
          valor: valores[i],
        })),
      });
      await this.notificacoes.enviar(tx, {
        destinatario: destino,
        assunto: `Em Dia · acordo aprovado (unidade ${codigo})`,
        corpo: `Seu acordo foi aprovado: entrada de ${brl(p.valorEntrada)} em ${formatarData(p.dataEntrada)} e ${p.numeroParcelas} parcelas de ${brl(p.valorParcela)}.`,
        cobrancaId: p.cobrancaId,
      });
      await this.calculo.recalcular(tx, p.cobrancaId);
    });
    return { ok: true, situacao: 'ACORDO_ATIVO' };
  }

  /** UC06 · recusar exige motivo (CA06.2). */
  async recusar(condominioId: string, id: string, motivo: string, ator: Ator) {
    if (!motivo.trim()) throw invalido('MOTIVO_OBRIGATORIO', 'Escreva o motivo da recusa.');
    const p = await this.detalhe(condominioId, id);
    if (p.situacao !== 'PENDENTE') throw conflito('PROPOSTA_DECIDIDA', 'Esta proposta já foi decidida.');
    const { codigo, destino } = await this.contato(p.cobrancaId);
    const r = await this.prisma.$transaction(async (tx) => {
      const t = await this.estados.transitar(tx, {
        cobrancaId: p.cobrancaId,
        evento: 'RECUSAR',
        contexto: { cienciaRegistrada: !!p.historico.cienciaEm },
        ator,
        descricao: `Proposta recusada pela síndica · motivo: ${motivo.trim()}`,
        ultimaAcao: `Proposta recusada em ${formatarData(this.relogio.hoje()).slice(0, 5)}`,
      });
      await tx.propostaAcordo.update({
        where: { id },
        data: {
          situacao: 'RECUSADA',
          motivoRecusa: motivo.trim(),
          decididaEm: new Date(),
          decididaPorId: ator.usuarioId ?? null,
        },
      });
      await this.notificacoes.enviar(tx, {
        destinatario: destino,
        assunto: `Em Dia · proposta não aprovada (unidade ${codigo})`,
        corpo: `Sua proposta não foi aprovada. Motivo: ${motivo.trim()}. Você pode enviar uma nova proposta.`,
        cobrancaId: p.cobrancaId,
      });
      return t;
    });
    return { ok: true, situacao: r.para };
  }

  /** UC07 · pagamento total (CA07.1), parcial (CA07.2) ou de parcela do acordo. */
  async registrarPagamento(condominioId: string, cobrancaId: string, b: PagamentoInput, ator: Ator) {
    const cob = await this.prisma.cobranca.findFirst({
      where: { id: cobrancaId, unidade: { condominioId } },
      include: {
        propostas: { where: { situacao: 'APROVADA' }, include: { parcelas: { orderBy: { numero: 'asc' } } } },
      },
    });
    if (!cob) throw naoEncontrado('Cobrança');
    const m = await this.calculo.memoria(cobrancaId, b.data);
    const valor = new D(b.valor).toFixed(2);
    return this.prisma.$transaction(async (tx) => {
      if (cob.situacao === 'ACORDO_ATIVO') {
        const parcelas = cob.propostas[0]?.parcelas ?? [];
        const parcela = b.parcelaId
          ? parcelas.find((x) => x.id === b.parcelaId)
          : parcelas.find((x) => x.situacao !== 'PAGA');
        if (!parcela) throw invalido('PARCELA', 'Parcela não encontrada.');
        await tx.pagamento.create({
          data: {
            cobrancaId,
            parcelaId: parcela.id,
            data: paraDate(b.data),
            valor,
            forma: b.forma,
            registradoPorId: ator.usuarioId ?? null,
          },
        });
        await tx.parcela.update({
          where: { id: parcela.id },
          data: { situacao: 'PAGA', pagaEm: paraDate(b.data) },
        });
        const restantes = parcelas.filter((x) => x.id !== parcela.id && x.situacao !== 'PAGA').length;
        const rotulo = parcela.numero === 0 ? 'Entrada' : `Parcela ${parcela.numero}/${parcelas.length - 1}`;
        if (restantes === 0) {
          await this.estados.transitar(tx, {
            cobrancaId,
            evento: 'REGISTRAR_PAGAMENTO',
            contexto: { ultimaParcelaPaga: true },
            ator,
            descricao: `${rotulo} paga (${brl(valor)}); acordo quitado (RGN05)`,
            ultimaAcao: `Quitada em ${formatarData(b.data).slice(0, 5)}`,
          });
        } else {
          await tx.eventoHistorico.create({
            data: {
              cobrancaId,
              usuario: ator.descricao,
              usuarioId: ator.usuarioId ?? null,
              tipo: 'PAGAMENTO_REGISTRADO',
              descricao: `${rotulo} paga (${brl(valor)})`,
            },
          });
          await tx.cobranca.update({
            where: { id: cobrancaId },
            data: { ultimaAcao: `${rotulo} paga em ${formatarData(b.data).slice(0, 5)}` },
          });
        }
        await this.calculo.recalcular(tx, cobrancaId);
        return {
          quitada: restantes === 0,
          saldo: restantes === 0 ? '0.00' : undefined,
          mensagem:
            restantes === 0
              ? 'Pagamento registrado. A última parcela foi paga e a cobrança foi marcada como Quitada (RGN05).'
              : `${rotulo} registrada como paga.`,
        };
      }
      await tx.pagamento.create({
        data: {
          cobrancaId,
          data: paraDate(b.data),
          valor,
          forma: b.forma,
          registradoPorId: ator.usuarioId ?? null,
        },
      });
      if (cobreDebito(valor, m.saldo)) {
        await this.estados.transitar(tx, {
          cobrancaId,
          evento: 'REGISTRAR_PAGAMENTO',
          contexto: { valorCobreDebito: true },
          ator,
          descricao: `Pagamento de ${brl(valor)} registrado; cobre o débito atualizado (RGN05)`,
          ultimaAcao: `Quitada em ${formatarData(b.data).slice(0, 5)}`,
        });
        await this.calculo.recalcular(tx, cobrancaId);
        return {
          quitada: true,
          saldo: '0.00',
          mensagem:
            'Pagamento registrado. O valor cobre o débito atualizado e a cobrança foi marcada como Quitada (RGN05).',
        };
      }
      if (cob.situacao === 'JUDICIALIZADA')
        throw conflito('RGN05', 'Cobrança judicializada só é quitada por registro do advogado (RGN05).');
      const saldo = new D(m.saldo).minus(valor).toFixed(2);
      await tx.eventoHistorico.create({
        data: {
          cobrancaId,
          usuario: ator.descricao,
          usuarioId: ator.usuarioId ?? null,
          tipo: 'PAGAMENTO_PARCIAL',
          descricao: `Pagamento parcial de ${brl(valor)}; saldo restante de ${brl(saldo)}`,
        },
      });
      await tx.cobranca.update({
        where: { id: cobrancaId },
        data: { ultimaAcao: `Pagamento parcial em ${formatarData(b.data).slice(0, 5)}` },
      });
      await this.calculo.recalcular(tx, cobrancaId);
      return {
        quitada: false,
        saldo,
        mensagem: `Pagamento parcial registrado. Saldo restante de ${brl(saldo)}; a cobrança continua aberta.`,
      };
    });
  }

  /** TL04 · débito da própria unidade (condômino). */
  async meuDebito(unidadeId: string, condominioId: string) {
    const cob = await this.prisma.cobranca.findFirst({
      where: { unidadeId, situacao: { notIn: ['QUITADA', 'ENCERRADA'] } },
      include: {
        unidade: { include: { condominos: { where: { titular: true }, take: 1 } } },
        propostas: {
          orderBy: { criadaEm: 'desc' },
          take: 1,
          include: { parcelas: { orderBy: { numero: 'asc' } } },
        },
      },
    });
    const params = await this.parametros(condominioId);
    if (!cob) return { emDia: true, parametros: params, hoje: this.relogio.hoje() };
    const m = await this.calculo.memoria(cob.id);
    const ultima = cob.propostas[0];
    return {
      emDia: false,
      hoje: this.relogio.hoje(),
      unidade: cob.unidade.codigo,
      primeiroNome: (cob.unidade.condominos[0]?.nome ?? '').split(' ')[0],
      situacao: cob.situacao,
      memoria: m,
      parametros: params,
      proposta: ultima
        ? {
            situacao: ultima.situacao,
            valorEntrada: ultima.valorEntrada.toFixed(2),
            numeroParcelas: ultima.numeroParcelas,
            valorParcela: ultima.valorParcela.toFixed(2),
            prazoResposta: deDate(ultima.prazoResposta),
            motivoRecusa: ultima.motivoRecusa,
            parcelas: ultima.parcelas.map((x) => ({
              numero: x.numero,
              vencimento: deDate(x.vencimento),
              valor: x.valor.toFixed(2),
              situacao: x.situacao,
            })),
          }
        : null,
    };
  }
}
