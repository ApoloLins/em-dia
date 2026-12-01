/**
 * MÁQUINA DE ESTADOS DA COBRANÇA (D03, diagrama de estados).
 * Função pura: recebe a situação atual, o evento e o contexto das guardas e devolve a
 * nova situação, ou lança TransicaoInvalidaError (a API responde 409).
 * Na API, só o CobrancaEstadoService chama esta função e grava a nova situação.
 */
import { Perfil, Situacao } from './enums';
import { SITUACAO_UI } from './rotulos';

export const EventoCobranca = {
  REGISTRAR_TAXA: 'REGISTRAR_TAXA',
  NOTIFICAR: 'NOTIFICAR',
  PROPOR_ACORDO: 'PROPOR_ACORDO',
  APROVAR: 'APROVAR',
  RECUSAR: 'RECUSAR',
  REGISTRAR_PAGAMENTO: 'REGISTRAR_PAGAMENTO',
  VENCER: 'VENCER',
  ENCAMINHAR: 'ENCAMINHAR',
  REGISTRAR_QUITACAO: 'REGISTRAR_QUITACAO',
  EXTINGUIR: 'EXTINGUIR',
} as const;
export type EventoCobranca = (typeof EventoCobranca)[keyof typeof EventoCobranca];

/** Dados que as guardas do diagrama precisam. Cada evento usa só os seus. */
export interface ContextoTransicao {
  /** Dias de atraso da taxa mais antiga. */
  atrasoDias?: number;
  /** Existe notificação formal com ciência registrada. */
  cienciaRegistrada?: boolean;
  /** Proposta dentro dos limites da RGN03. */
  dentroLimites?: boolean;
  /** Pagamento quita a última parcela do acordo. */
  ultimaParcelaPaga?: boolean;
  /** Valor pago ≥ débito atualizado na data (RGN05). */
  valorCobreDebito?: boolean;
  /** Dias de atraso da parcela mais atrasada do acordo (RGN04). */
  diasParcelaAtrasada?: number;
  /** Quem executa (registrarQuitacao e extinguir são do advogado). */
  perfil?: Perfil | 'SISTEMA';
}

export type CodigoErroTransicao =
  'TRANSICAO_INVALIDA' | 'GUARDA' | 'RGN02' | 'RGN03' | 'RGN04' | 'RGN05' | 'PROPOSTA_PENDENTE';

export class TransicaoInvalidaError extends Error {
  constructor(
    public readonly codigo: CodigoErroTransicao,
    mensagem: string,
    public readonly de: Situacao | null,
    public readonly evento: EventoCobranca,
  ) {
    super(mensagem);
    this.name = 'TransicaoInvalidaError';
  }
}

const VERBO: Record<EventoCobranca, string> = {
  REGISTRAR_TAXA: 'ser aberta de novo',
  NOTIFICAR: 'receber a notificação formal',
  PROPOR_ACORDO: 'receber proposta de acordo',
  APROVAR: 'ter acordo aprovado',
  RECUSAR: 'ter proposta recusada',
  REGISTRAR_PAGAMENTO: 'ser quitada por este pagamento',
  VENCER: 'ter o acordo rompido',
  ENCAMINHAR: 'ser encaminhada ao advogado',
  REGISTRAR_QUITACAO: 'receber quitação judicial',
  EXTINGUIR: 'ser extinta',
};

/** Mensagem de bloqueio do encaminhamento (CA08.2), igual à do protótipo quando faltam as duas condições. */
export function mensagemRgn02(cienciaRegistrada: boolean, atrasoDias: number): string {
  const semCiencia = !cienciaRegistrada;
  const semPrazo = atrasoDias < 90;
  let motivo: string;
  if (semCiencia && semPrazo) {
    motivo =
      'Esta cobrança não tem notificação formal com ciência registrada e a taxa mais antiga não completou 90 dias de atraso (RGN02).';
  } else if (semCiencia) {
    motivo = 'Esta cobrança não tem notificação formal com ciência registrada (RGN02).';
  } else {
    motivo = `A taxa mais antiga tem ${atrasoDias} dias de atraso; o encaminhamento exige 90 dias ou mais (RGN02).`;
  }
  return `Encaminhamento bloqueado. ${motivo} Envie a notificação pela tela da cobrança.`;
}

function invalida(de: Situacao | null, evento: EventoCobranca): TransicaoInvalidaError {
  const rotulo = de ? SITUACAO_UI[de].rotulo : 'inexistente';
  return new TransicaoInvalidaError(
    'TRANSICAO_INVALIDA',
    `A cobrança está na situação "${rotulo}" e não pode ${VERBO[evento]}.`,
    de,
    evento,
  );
}

/**
 * Calcula a próxima situação. Qualquer transição fora do diagrama do D03 é recusada.
 */
export function proximaSituacao(
  de: Situacao | null,
  evento: EventoCobranca,
  ctx: ContextoTransicao = {},
): Situacao {
  const erro = (codigo: CodigoErroTransicao, msg: string) =>
    new TransicaoInvalidaError(codigo, msg, de, evento);

  switch (evento) {
    case 'REGISTRAR_TAXA':
      if (de === null) return 'EM_ABERTO';
      throw invalida(de, evento);

    case 'NOTIFICAR':
      if (de !== 'EM_ABERTO') throw invalida(de, evento);
      if ((ctx.atrasoDias ?? 0) < 30)
        throw erro('GUARDA', 'A notificação formal só pode ser enviada com 30 dias ou mais de atraso.');
      return 'NOTIFICADA';

    case 'PROPOR_ACORDO':
      if (de === 'EM_NEGOCIACAO')
        throw erro(
          'PROPOSTA_PENDENTE',
          'Já existe uma proposta aguardando a decisão do síndico. Aguarde a resposta antes de enviar outra.',
        );
      if (de !== 'EM_ABERTO' && de !== 'NOTIFICADA') throw invalida(de, evento);
      if (ctx.dentroLimites !== true)
        throw erro('RGN03', 'A proposta está fora das regras de acordo do condomínio (RGN03).');
      return 'EM_NEGOCIACAO';

    case 'APROVAR':
      if (de !== 'EM_NEGOCIACAO') throw invalida(de, evento);
      return 'ACORDO_ATIVO';

    case 'RECUSAR':
      if (de !== 'EM_NEGOCIACAO') throw invalida(de, evento);
      return ctx.cienciaRegistrada ? 'NOTIFICADA' : 'EM_ABERTO';

    case 'REGISTRAR_PAGAMENTO':
      if (de === 'JUDICIALIZADA')
        throw erro('RGN05', 'Cobrança judicializada só é quitada por registro do advogado (RGN05).');
      if (de === 'ACORDO_ATIVO') {
        if (ctx.ultimaParcelaPaga) return 'QUITADA';
        throw erro('RGN05', 'O acordo só é quitado quando a última parcela é paga (RGN05).');
      }
      if (de === 'EM_ABERTO' || de === 'NOTIFICADA') {
        if (ctx.valorCobreDebito) return 'QUITADA';
        throw erro('RGN05', 'O valor pago não cobre o débito atualizado na data (RGN05).');
      }
      throw invalida(de, evento);

    case 'VENCER':
      if (de !== 'ACORDO_ATIVO') throw invalida(de, evento);
      if ((ctx.diasParcelaAtrasada ?? 0) <= 30)
        throw erro('RGN04', 'O acordo só é rompido com parcela vencida há mais de 30 dias (RGN04).');
      return 'ACORDO_DESCUMPRIDO';

    case 'ENCAMINHAR':
      if (de === 'ACORDO_DESCUMPRIDO') return 'JUDICIALIZADA';
      if (de === 'EM_ABERTO' || de === 'NOTIFICADA') {
        const ciencia = ctx.cienciaRegistrada === true;
        const dias = ctx.atrasoDias ?? 0;
        if (de === 'NOTIFICADA' && ciencia && dias >= 90) return 'JUDICIALIZADA';
        throw erro('RGN02', mensagemRgn02(ciencia, dias));
      }
      throw invalida(de, evento);

    case 'REGISTRAR_QUITACAO':
    case 'EXTINGUIR':
      if (de !== 'JUDICIALIZADA') throw invalida(de, evento);
      if (ctx.perfil !== 'ADVOGADO')
        throw erro('RGN05', 'Somente o advogado registra a quitação ou a extinção judicial (RGN05).');
      return evento === 'REGISTRAR_QUITACAO' ? 'QUITADA' : 'ENCERRADA';
  }
}

/** Todas as transições do diagrama (de → para), para documentação e testes. */
export const TRANSICOES_DO_DIAGRAMA: Array<[Situacao | null, EventoCobranca, Situacao]> = [
  [null, 'REGISTRAR_TAXA', 'EM_ABERTO'],
  ['EM_ABERTO', 'NOTIFICAR', 'NOTIFICADA'],
  ['EM_ABERTO', 'PROPOR_ACORDO', 'EM_NEGOCIACAO'],
  ['NOTIFICADA', 'PROPOR_ACORDO', 'EM_NEGOCIACAO'],
  ['EM_NEGOCIACAO', 'APROVAR', 'ACORDO_ATIVO'],
  ['EM_NEGOCIACAO', 'RECUSAR', 'NOTIFICADA'],
  ['EM_NEGOCIACAO', 'RECUSAR', 'EM_ABERTO'],
  ['ACORDO_ATIVO', 'REGISTRAR_PAGAMENTO', 'QUITADA'],
  ['ACORDO_ATIVO', 'VENCER', 'ACORDO_DESCUMPRIDO'],
  ['NOTIFICADA', 'ENCAMINHAR', 'JUDICIALIZADA'],
  ['ACORDO_DESCUMPRIDO', 'ENCAMINHAR', 'JUDICIALIZADA'],
  ['EM_ABERTO', 'REGISTRAR_PAGAMENTO', 'QUITADA'],
  ['NOTIFICADA', 'REGISTRAR_PAGAMENTO', 'QUITADA'],
  ['JUDICIALIZADA', 'REGISTRAR_QUITACAO', 'QUITADA'],
  ['JUDICIALIZADA', 'EXTINGUIR', 'ENCERRADA'],
];
