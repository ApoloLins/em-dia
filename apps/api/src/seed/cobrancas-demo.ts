/**
 * Cobranças da demonstração (iguais ao protótipo) + 25 genéricas para reproduzir a
 * distribuição do painel (9 em aberto, 11 notificadas, 2 em negociação, 6 acordos ativos,
 * 2 descumpridos, 4 judicializadas = 34 unidades inadimplentes, mais 1 quitada).
 *
 * O histórico é reproduzido PELA MÁQUINA DE ESTADOS (CobrancaEstadoService), nas datas
 * do protótipo: nenhuma situação é gravada diretamente.
 */
import { Prisma, PrismaClient, TipoAndamento } from '@prisma/client';
import {
  brl,
  calcularDebito,
  D,
  DataISO,
  diasEntre,
  formatarData,
  rotuloCompetencia,
  SerieIndice,
  simularAcordo,
  somarCompetencia,
  somarDias,
  somarDiasUteis,
} from '@emdia/shared';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { CobrancaEstadoService } from '../cobrancas/cobranca-estado.service';
import { instanteRecife, paraDate } from '../comum/datas-db';
import { Ator, ATOR_SISTEMA } from '../comum/tipos';

type Passo =
  | { tipo: 'lembrete'; data: DataISO }
  | { tipo: 'notificacao'; data: DataISO; canal?: 'WHATSAPP' | 'EMAIL'; ciencia?: string }
  | {
      tipo: 'proposta';
      data: DataISO;
      pct: string;
      parcelas: number;
      entrada: DataISO;
      aprovadaEm?: DataISO;
    }
  | { tipo: 'pagaParcela'; numero: number; data: DataISO }
  | { tipo: 'vencer'; data: DataISO }
  | { tipo: 'encaminhar'; data: DataISO }
  | { tipo: 'andamento'; data: DataISO; andamento: TipoAndamento; descricao: string; processo?: string }
  | { tipo: 'quitar'; data: DataISO };

export interface CobrancaDemo {
  codigo: string;
  competencias: string[];
  passos: Passo[];
  ultimaAcao: string;
}

/** n competências terminando em `ultima` (como seq() do protótipo). */
export function seq(n: number, ultima: string): string[] {
  return Array.from({ length: n }, (_, i) => somarCompetencia(ultima, i - n + 1));
}

const venc = (c: string) => `${c}-10`;
const PROCESSO_B201 = '0021457-88.2026.8.17.2810';

export const COBRANCAS_NOMEADAS: CobrancaDemo[] = [
  {
    codigo: 'C-203',
    competencias: seq(4, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-08-15' },
      { tipo: 'notificacao', data: '2026-09-09', canal: 'WHATSAPP', ciencia: '2026-09-09 14:32' },
    ],
    ultimaAcao: 'Notificação com ciência em 09/09',
  },
  {
    codigo: 'A-101',
    competencias: seq(9, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-03-15' },
      { tipo: 'notificacao', data: '2026-08-12', canal: 'WHATSAPP', ciencia: '2026-08-12 15:10' },
    ],
    ultimaAcao: 'Notificação com ciência em 12/08',
  },
  {
    codigo: 'D-305',
    competencias: seq(4, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-08-15' },
      { tipo: 'lembrete', data: '2026-11-15' },
    ],
    ultimaAcao: 'Lembrete enviado em 15/11',
  },
  {
    codigo: 'B-402',
    competencias: seq(2, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-10-15' },
      { tipo: 'notificacao', data: '2026-11-09', ciencia: '2026-11-09 19:05' },
      { tipo: 'proposta', data: '2026-11-30', pct: '0.25', parcelas: 3, entrada: '2026-12-10' },
    ],
    ultimaAcao: 'Proposta de acordo em 30/11',
  },
  {
    codigo: 'B-110',
    competencias: seq(3, '2026-09'),
    passos: [
      { tipo: 'lembrete', data: '2026-07-15' },
      { tipo: 'notificacao', data: '2026-08-09', ciencia: '2026-08-09 10:20' },
      {
        tipo: 'proposta',
        data: '2026-09-25',
        pct: '0.20',
        parcelas: 6,
        entrada: '2026-10-05',
        aprovadaEm: '2026-09-28',
      },
      { tipo: 'pagaParcela', numero: 0, data: '2026-10-05' },
      { tipo: 'pagaParcela', numero: 1, data: '2026-11-05' },
    ],
    ultimaAcao: 'Parcela 1/6 paga em 05/11',
  },
  {
    codigo: 'E-207',
    competencias: seq(5, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-07-15' },
      { tipo: 'notificacao', data: '2026-08-09', ciencia: '2026-08-10 09:00' },
      {
        tipo: 'proposta',
        data: '2026-08-20',
        pct: '0.20',
        parcelas: 3,
        entrada: '2026-08-28',
        aprovadaEm: '2026-08-21',
      },
      { tipo: 'pagaParcela', numero: 0, data: '2026-08-28' },
      { tipo: 'pagaParcela', numero: 1, data: '2026-09-28' },
      { tipo: 'vencer', data: '2026-11-28' },
    ],
    ultimaAcao: 'Parcela 2/3 vencida há 34 dias',
  },
  {
    codigo: 'F-501',
    competencias: seq(2, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-10-15' },
      { tipo: 'notificacao', data: '2026-11-09', ciencia: '2026-11-12 08:40' },
    ],
    ultimaAcao: 'Notificação com ciência em 12/11',
  },
  {
    codigo: 'B-201',
    competencias: seq(8, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-04-15' },
      { tipo: 'notificacao', data: '2026-05-10', ciencia: '2026-05-11 11:00' },
      { tipo: 'encaminhar', data: '2026-09-22' },
      {
        tipo: 'andamento',
        data: '2026-10-03',
        andamento: 'AJUIZAMENTO',
        descricao: `Execução de título extrajudicial distribuída (processo ${PROCESSO_B201}).`,
        processo: PROCESSO_B201,
      },
      {
        tipo: 'andamento',
        data: '2026-10-21',
        andamento: 'CITACAO',
        descricao: 'Mandado de citação expedido.',
      },
    ],
    ultimaAcao: 'Execução ajuizada em 03/10',
  },
  {
    codigo: 'C-108',
    competencias: seq(1, '2026-11'),
    passos: [{ tipo: 'lembrete', data: '2026-11-15' }],
    ultimaAcao: 'Lembrete enviado em 15/11',
  },
  {
    codigo: 'A-309',
    competencias: seq(2, '2026-10'),
    passos: [
      { tipo: 'lembrete', data: '2026-09-15' },
      { tipo: 'quitar', data: '2026-11-27' },
    ],
    ultimaAcao: 'Quitada em 27/11',
  },
];

/** 25 cobranças genéricas (devedores fictícios) para completar a distribuição do painel. */
export function cobrancasGenericas(): CobrancaDemo[] {
  const out: CobrancaDemo[] = [];
  const emAberto = ['A-102', 'A-205', 'A-404', 'B-103', 'B-306', 'B-503', 'C-104'];
  emAberto.forEach((codigo, i) => {
    const comps = i < 4 ? seq(1, '2026-11') : seq(2, '2026-11');
    out.push({
      codigo,
      competencias: comps,
      passos: [{ tipo: 'lembrete', data: '2026-11-15' }],
      ultimaAcao: 'Lembrete enviado em 15/11',
    });
  });
  const notificadas = ['C-302', 'C-407', 'D-101', 'D-208', 'D-402', 'D-506', 'E-105', 'E-303', 'E-408'];
  notificadas.forEach((codigo, i) => {
    const comps = i % 2 === 0 ? seq(3, '2026-11') : seq(2, '2026-11');
    const formal = somarDias(venc(comps[0]), 30);
    const ciencia = somarDias(formal, 1);
    out.push({
      codigo,
      competencias: comps,
      passos: [
        { tipo: 'lembrete', data: somarDias(venc(comps[0]), 5) },
        { tipo: 'notificacao', data: formal, ciencia: `${ciencia} 10:00` },
      ],
      ultimaAcao: `Notificação com ciência em ${formatarData(ciencia).slice(0, 5)}`,
    });
  });
  const acordos = ['F-102', 'F-204', 'F-307', 'F-405', 'A-503'];
  acordos.forEach((codigo, i) => {
    const pagas = i % 2 === 0 ? 2 : 1;
    out.push({
      codigo,
      competencias: seq(3, '2026-10'),
      passos: [
        { tipo: 'lembrete', data: '2026-08-15' },
        { tipo: 'notificacao', data: '2026-09-09', ciencia: '2026-09-10 09:30' },
        {
          tipo: 'proposta',
          data: '2026-10-20',
          pct: '0.20',
          parcelas: 4,
          entrada: '2026-10-30',
          aprovadaEm: '2026-10-22',
        },
        { tipo: 'pagaParcela', numero: 0, data: '2026-10-30' },
        ...(pagas === 2 ? [{ tipo: 'pagaParcela' as const, numero: 1, data: '2026-11-30' }] : []),
      ],
      ultimaAcao: pagas === 2 ? 'Parcela 1/4 paga em 30/11' : 'Entrada paga em 30/10',
    });
  });
  out.push({
    codigo: 'B-207',
    competencias: seq(4, '2026-11'),
    passos: [
      { tipo: 'lembrete', data: '2026-08-15' },
      { tipo: 'notificacao', data: '2026-09-09', ciencia: '2026-09-09 18:00' },
      {
        tipo: 'proposta',
        data: '2026-09-15',
        pct: '0.30',
        parcelas: 2,
        entrada: '2026-09-25',
        aprovadaEm: '2026-09-16',
      },
      { tipo: 'pagaParcela', numero: 0, data: '2026-09-25' },
      { tipo: 'vencer', data: '2026-11-26' },
    ],
    ultimaAcao: 'Parcela 1/2 vencida há 37 dias',
  });
  ['C-501', 'D-203', 'E-502'].forEach((codigo, i) => {
    const passos: Passo[] = [
      { tipo: 'lembrete', data: '2026-04-15' },
      { tipo: 'notificacao', data: '2026-05-10', ciencia: '2026-05-12 10:00' },
      { tipo: 'encaminhar', data: '2026-10-15' },
    ];
    if (i === 0) {
      passos.push({
        tipo: 'andamento',
        data: '2026-11-05',
        andamento: 'AJUIZAMENTO',
        descricao: 'Execução de título extrajudicial distribuída.',
      });
    }
    out.push({
      codigo,
      competencias: seq(6, '2026-09'),
      passos,
      ultimaAcao: i === 0 ? 'Execução ajuizada em 05/11' : 'Encaminhada ao advogado em 15/10',
    });
  });
  return out;
}

interface Contexto {
  condominioId: string;
  serie: SerieIndice;
  params: {
    percentualMulta: string;
    jurosMensal: string;
    entradaMinima: string;
    maxParcelas: number;
    parcelaMinima: string;
  };
  prazoResposta: number;
  sindica: Ator;
  adm: Ator;
  advogado: Ator & { usuarioId: string };
}

const REGUA: Ator = { descricao: 'Sistema (régua automática)', perfil: 'SISTEMA' };

/** Reproduz o histórico de uma cobrança, passo a passo, pela máquina de estados. */
async function criarCobranca(
  tx: Prisma.TransactionClient,
  estados: CobrancaEstadoService,
  auditoria: AuditoriaService,
  ctx: Contexto,
  spec: CobrancaDemo,
): Promise<string> {
  const unidade = await tx.unidade.findFirstOrThrow({
    where: { condominioId: ctx.condominioId, codigo: spec.codigo },
    include: { condominos: { where: { titular: true }, take: 1 } },
  });
  const comps = [...spec.competencias].sort();
  const taxas = comps.map((c) => ({ competencia: c, vencimento: venc(c), valor: '430.00' }));
  const abertura = somarDias(taxas[0].vencimento, 1);

  const cobrancaId = await estados.abrir(tx, {
    unidadeId: unidade.id,
    dataAbertura: paraDate(abertura),
    ator: ATOR_SISTEMA,
    descricao: `Cobrança aberta: taxa de ${rotuloCompetencia(comps[0])} vencida`,
    dataHora: instanteRecife(abertura, '06:00'),
  });
  for (const t of taxas) {
    await tx.taxaCondominial.create({
      data: {
        unidadeId: unidade.id,
        cobrancaId,
        competencia: t.competencia,
        vencimento: paraDate(t.vencimento),
        valorOriginal: t.valor,
      },
    });
    await auditoria.registrar(tx, {
      cobrancaId,
      ator: ctx.adm,
      tipo: 'TAXA_REGISTRADA',
      descricao: `Taxa de ${rotuloCompetencia(t.competencia)} registrada (${brl(t.valor)})`,
      dataHora: instanteRecife(somarDias(t.vencimento, 1), '06:01'),
    });
  }

  const vencidasAte = (data: DataISO) => taxas.filter((t) => t.vencimento < data);
  const atrasoEm = (data: DataISO) => diasEntre(taxas[0].vencimento, data);
  let ciencia = false;
  let proposta: {
    id: string;
    parcelas: { id: string; numero: number; vencimento: DataISO; valor: string }[];
  } | null = null;
  const canalEmail = unidade.condominos[0]?.email ? 'EMAIL' : 'OUTBOX';

  for (const p of spec.passos) {
    switch (p.tipo) {
      case 'lembrete': {
        await tx.notificacao.create({
          data: {
            cobrancaId,
            tipo: 'LEMBRETE',
            canal: canalEmail,
            dataEnvio: instanteRecife(p.data, '09:00'),
          },
        });
        await auditoria.registrar(tx, {
          cobrancaId,
          ator: REGUA,
          tipo: 'LEMBRETE_ENVIADO',
          descricao: 'Lembrete enviado por e-mail · régua automática D+5',
          dataHora: instanteRecife(p.data, '09:00'),
        });
        break;
      }
      case 'notificacao': {
        const canal = p.canal ?? 'WHATSAPP';
        const envio = instanteRecife(p.data, '09:00');
        const cienciaEm = p.ciencia ? instanteRecife(p.ciencia.slice(0, 10), p.ciencia.slice(11)) : null;
        await tx.notificacao.create({
          data: { cobrancaId, tipo: 'FORMAL', canal, dataEnvio: envio, dataCiencia: cienciaEm },
        });
        const meio = canal === 'WHATSAPP' ? 'WhatsApp' : 'e-mail';
        await estados.transitar(tx, {
          cobrancaId,
          evento: 'NOTIFICAR',
          contexto: { atrasoDias: atrasoEm(p.data) },
          ator: REGUA,
          descricao: `Notificação formal enviada por ${meio} · régua automática D+30`,
          dataHora: envio,
        });
        if (cienciaEm) {
          ciencia = true;
          await auditoria.registrar(tx, {
            cobrancaId,
            ator: { descricao: `Condômino da unidade ${spec.codigo}`, perfil: 'CONDOMINO' },
            tipo: 'CIENCIA_REGISTRADA',
            descricao: 'Ciência registrada: o condômino abriu a notificação pelo link',
            dataHora: cienciaEm,
          });
        }
        break;
      }
      case 'proposta': {
        const debito = calcularDebito(vencidasAte(p.data), ctx.params, ctx.serie, p.data);
        const sim = simularAcordo(
          {
            debito: debito.total,
            percentualEntrada: p.pct,
            numeroParcelas: p.parcelas,
            dataEntrada: p.entrada,
          },
          ctx.params,
        );
        if (!sim.valida)
          throw new Error(
            `Proposta de demonstração inválida em ${spec.codigo}: ${sim.violacoes[0].mensagem}`,
          );
        const criada = await tx.propostaAcordo.create({
          data: {
            cobrancaId,
            valorDebito: sim.debito,
            percentualEntrada: sim.percentualEntrada,
            valorEntrada: sim.valorEntrada,
            numeroParcelas: sim.numeroParcelas,
            valorParcela: sim.valorParcela,
            valorUltimaParcela: sim.valorUltimaParcela,
            competencias: debito.taxas.map((t) => t.competencia),
            dataEntrada: paraDate(p.entrada),
            criadaEm: instanteRecife(p.data, '20:15'),
            prazoResposta: paraDate(somarDiasUteis(p.data, ctx.prazoResposta)),
          },
        });
        const pctTexto = `${new D(p.pct).times(100).toString()}%`;
        await estados.transitar(tx, {
          cobrancaId,
          evento: 'PROPOR_ACORDO',
          contexto: { dentroLimites: true },
          ator: { descricao: `Condômino da unidade ${spec.codigo}`, perfil: 'CONDOMINO' },
          descricao: `Proposta de acordo recebida · entrada de ${pctTexto} + ${p.parcelas} parcelas`,
          dataHora: instanteRecife(p.data, '20:15'),
        });
        if (p.aprovadaEm) {
          const decisao = instanteRecife(p.aprovadaEm, '10:00');
          await tx.propostaAcordo.update({
            where: { id: criada.id },
            data: { situacao: 'APROVADA', decididaEm: decisao, decididaPorId: ctx.sindica.usuarioId },
          });
          const parcelas = [];
          for (const x of sim.parcelas) {
            const parc = await tx.parcela.create({
              data: {
                propostaId: criada.id,
                numero: x.numero,
                vencimento: paraDate(x.vencimento),
                valor: x.valor,
              },
            });
            parcelas.push({ id: parc.id, numero: x.numero, vencimento: x.vencimento, valor: x.valor });
          }
          proposta = { id: criada.id, parcelas };
          await estados.transitar(tx, {
            cobrancaId,
            evento: 'APROVAR',
            ator: ctx.sindica,
            descricao: `Acordo aprovado pela síndica · ${sim.numeroParcelas} parcelas geradas`,
            dataHora: decisao,
          });
        }
        break;
      }
      case 'pagaParcela': {
        if (!proposta) throw new Error(`Parcela sem acordo em ${spec.codigo}`);
        const parc = proposta.parcelas.find((x) => x.numero === p.numero)!;
        await tx.pagamento.create({
          data: {
            cobrancaId,
            parcelaId: parc.id,
            data: paraDate(p.data),
            valor: parc.valor,
            forma: 'BOLETO',
            registradoPorId: ctx.adm.usuarioId,
            criadoEm: instanteRecife(p.data, '16:00'),
          },
        });
        await tx.parcela.update({
          where: { id: parc.id },
          data: { situacao: 'PAGA', pagaEm: paraDate(p.data) },
        });
        const rotulo = p.numero === 0 ? 'Entrada' : `Parcela ${p.numero}/${proposta.parcelas.length - 1}`;
        await auditoria.registrar(tx, {
          cobrancaId,
          ator: ctx.adm,
          tipo: 'PAGAMENTO_REGISTRADO',
          descricao: `${rotulo} paga (${brl(parc.valor)})`,
          dataHora: instanteRecife(p.data, '16:00'),
        });
        break;
      }
      case 'vencer': {
        if (!proposta) throw new Error(`Descumprimento sem acordo em ${spec.codigo}`);
        const atrasada = proposta.parcelas
          .filter((x) => x.vencimento < p.data)
          .find((x) => !spec.passos.some((s) => s.tipo === 'pagaParcela' && s.numero === x.numero))!;
        await tx.parcela.update({ where: { id: atrasada.id }, data: { situacao: 'VENCIDA' } });
        const n = proposta.parcelas.length - 1;
        await estados.transitar(tx, {
          cobrancaId,
          evento: 'VENCER',
          contexto: { diasParcelaAtrasada: diasEntre(atrasada.vencimento, p.data) },
          ator: ATOR_SISTEMA,
          descricao: `Acordo rompido: parcela ${atrasada.numero}/${n} vencida há mais de 30 dias; encargos restabelecidos (RGN04)`,
          dataHora: instanteRecife(p.data, '06:00'),
        });
        break;
      }
      case 'encaminhar': {
        await estados.transitar(tx, {
          cobrancaId,
          evento: 'ENCAMINHAR',
          contexto: { cienciaRegistrada: ciencia, atrasoDias: atrasoEm(p.data) },
          ator: ctx.sindica,
          descricao: `Encaminhada ao advogado ${ctx.advogado.descricao.replace(' (Advogado)', '')} com dossiê`,
          dataHora: instanteRecife(p.data, '11:00'),
        });
        await tx.cobranca.update({
          where: { id: cobrancaId },
          data: {
            advogadoId: ctx.advogado.usuarioId,
            encaminhadaEm: instanteRecife(p.data, '11:00'),
            recebidaEm: instanteRecife(p.data, '15:30'),
          },
        });
        await tx.andamentoJudicial.create({
          data: {
            cobrancaId,
            data: paraDate(p.data),
            tipo: 'RECEBIMENTO',
            descricao: 'Recebimento do dossiê confirmado pelo escritório.',
            registradoPorId: ctx.advogado.usuarioId,
          },
        });
        await auditoria.registrar(tx, {
          cobrancaId,
          ator: ctx.advogado,
          tipo: 'RECEBIMENTO_CONFIRMADO',
          descricao: 'Advogado confirmou o recebimento do dossiê',
          dataHora: instanteRecife(p.data, '15:30'),
        });
        break;
      }
      case 'andamento': {
        await tx.andamentoJudicial.create({
          data: {
            cobrancaId,
            data: paraDate(p.data),
            tipo: p.andamento,
            numeroProcesso: p.processo,
            descricao: p.descricao,
            registradoPorId: ctx.advogado.usuarioId,
          },
        });
        if (p.processo)
          await tx.cobranca.update({ where: { id: cobrancaId }, data: { numeroProcesso: p.processo } });
        await auditoria.registrar(tx, {
          cobrancaId,
          ator: ctx.advogado,
          tipo: 'ANDAMENTO_JUDICIAL',
          descricao: p.descricao,
          dataHora: instanteRecife(p.data, '17:00'),
        });
        break;
      }
      case 'quitar': {
        const debito = calcularDebito(vencidasAte(p.data), ctx.params, ctx.serie, p.data);
        await tx.pagamento.create({
          data: {
            cobrancaId,
            data: paraDate(p.data),
            valor: debito.total,
            forma: 'PIX',
            registradoPorId: ctx.adm.usuarioId,
            criadoEm: instanteRecife(p.data, '14:00'),
          },
        });
        await estados.transitar(tx, {
          cobrancaId,
          evento: 'REGISTRAR_PAGAMENTO',
          contexto: { valorCobreDebito: true },
          ator: ctx.adm,
          descricao: `Pagamento de ${brl(debito.total)} registrado; cobre o débito atualizado (RGN05)`,
          dataHora: instanteRecife(p.data, '14:00'),
        });
        break;
      }
    }
  }
  await tx.cobranca.update({ where: { id: cobrancaId }, data: { ultimaAcao: spec.ultimaAcao } });
  return cobrancaId;
}

/** Cria as cobranças da demonstração, uma vez (idempotente). Devolve quantas criou. */
export async function seedCobrancas(db: PrismaClient, condominioId: string): Promise<string[]> {
  const ja = await db.cobranca.count({ where: { unidade: { condominioId } } });
  if (ja > 0) return [];

  const cond = await db.condominio.findUniqueOrThrow({ where: { id: condominioId } });
  const usuarios = await db.usuario.findMany({ where: { condominioId } });
  const ator = (perfil: string): Ator & { usuarioId: string } => {
    const u = usuarios.find((x) => x.perfil === perfil)!;
    const rot = { SINDICO: 'Síndico', ADMINISTRADORA: 'Administradora', ADVOGADO: 'Advogado' }[perfil];
    return { usuarioId: u.id, descricao: `${u.nome} (${rot})`, perfil: u.perfil };
  };
  const indices = await db.indiceMensal.findMany({ where: { indice: cond.indiceCorrecao } });
  const ctx: Contexto = {
    condominioId,
    serie: Object.fromEntries(indices.map((i) => [i.competencia, i.variacao.toString()])),
    params: {
      percentualMulta: cond.percentualMulta.toString(),
      jurosMensal: cond.jurosMensal.toString(),
      entradaMinima: cond.entradaMinima.toString(),
      maxParcelas: cond.maxParcelas,
      parcelaMinima: cond.parcelaMinima.toString(),
    },
    prazoResposta: cond.prazoRespostaDiasUteis,
    sindica: ator('SINDICO'),
    adm: ator('ADMINISTRADORA'),
    advogado: ator('ADVOGADO'),
  };
  const auditoria = new AuditoriaService();
  const estados = new CobrancaEstadoService(auditoria);
  const ids: string[] = [];
  for (const spec of [...COBRANCAS_NOMEADAS, ...cobrancasGenericas()]) {
    ids.push(
      await db.$transaction((tx) => criarCobranca(tx, estados, auditoria, ctx, spec), { timeout: 60_000 }),
    );
  }
  return ids;
}
