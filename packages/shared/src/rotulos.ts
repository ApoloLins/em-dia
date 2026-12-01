import { FormaPagamento, Situacao, TipoAndamento } from './enums';

/** Rótulo e classe CSS de cada situação, iguais ao protótipo (chips). */
export const SITUACAO_UI: Record<Situacao, { rotulo: string; classe: string }> = {
  EM_ABERTO: { rotulo: 'Em aberto', classe: 's-aberto' },
  NOTIFICADA: { rotulo: 'Notificada', classe: 's-notificada' },
  EM_NEGOCIACAO: { rotulo: 'Em negociação', classe: 's-negociacao' },
  ACORDO_ATIVO: { rotulo: 'Acordo ativo', classe: 's-acordo' },
  ACORDO_DESCUMPRIDO: { rotulo: 'Acordo descumprido', classe: 's-descumprido' },
  JUDICIALIZADA: { rotulo: 'Judicializada', classe: 's-judicial' },
  QUITADA: { rotulo: 'Quitada', classe: 's-quitada' },
  ENCERRADA: { rotulo: 'Encerrada', classe: 's-judicial' },
};

/** Cores das barras do painel TL01 (as mesmas do protótipo). */
export const SITUACAO_COR_BARRA: Partial<Record<Situacao, string>> = {
  EM_ABERTO: '#C98C7E',
  NOTIFICADA: '#D8B56A',
  EM_NEGOCIACAO: '#8FA0B5',
  ACORDO_ATIVO: '#A1B0AB',
  ACORDO_DESCUMPRIDO: '#B86A5A',
  JUDICIALIZADA: '#929487',
};

export const FORMA_PAGAMENTO_ROTULO: Record<FormaPagamento, string> = {
  BOLETO: 'Boleto da administradora',
  PIX: 'Pix na conta do condomínio',
  DEPOSITO: 'Depósito',
};

export const TIPO_ANDAMENTO_ROTULO: Record<TipoAndamento, string> = {
  RECEBIMENTO: 'Recebimento do dossiê',
  AJUIZAMENTO: 'Ajuizamento',
  CITACAO: 'Citação',
  ACORDO_JUDICIAL: 'Acordo judicial',
  QUITACAO: 'Quitação',
  EXTINCAO: 'Extinção sem pagamento',
  OUTRO: 'Outro',
};

export const MESES_ABREV = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

/** "2026-08" -> "ago/2026" */
export function rotuloCompetencia(competencia: string): string {
  const [a, m] = competencia.split('-');
  return `${MESES_ABREV[Number(m) - 1]}/${a}`;
}
