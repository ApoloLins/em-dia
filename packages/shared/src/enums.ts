/**
 * Enums de domínio. Os valores são idênticos aos enums do schema Prisma
 * (apps/api/prisma/schema.prisma), para que API, worker e web falem a mesma língua.
 */

export const Situacao = {
  EM_ABERTO: 'EM_ABERTO',
  NOTIFICADA: 'NOTIFICADA',
  EM_NEGOCIACAO: 'EM_NEGOCIACAO',
  ACORDO_ATIVO: 'ACORDO_ATIVO',
  ACORDO_DESCUMPRIDO: 'ACORDO_DESCUMPRIDO',
  JUDICIALIZADA: 'JUDICIALIZADA',
  QUITADA: 'QUITADA',
  ENCERRADA: 'ENCERRADA',
} as const;
export type Situacao = (typeof Situacao)[keyof typeof Situacao];
export const SITUACOES = Object.values(Situacao) as Situacao[];

/** Situações em que a cobrança ainda está aberta (uma por unidade). */
export const SITUACOES_ATIVAS: Situacao[] = SITUACOES.filter(
  (s) => s !== Situacao.QUITADA && s !== Situacao.ENCERRADA,
);

export const Perfil = {
  SINDICO: 'SINDICO',
  ADMINISTRADORA: 'ADMINISTRADORA',
  ADVOGADO: 'ADVOGADO',
  /** Perfil lógico do condômino: não existe como Usuario, entra por link assinado. */
  CONDOMINO: 'CONDOMINO',
} as const;
export type Perfil = (typeof Perfil)[keyof typeof Perfil];

export const SituacaoProposta = {
  PENDENTE: 'PENDENTE',
  APROVADA: 'APROVADA',
  RECUSADA: 'RECUSADA',
} as const;
export type SituacaoProposta = (typeof SituacaoProposta)[keyof typeof SituacaoProposta];

export const SituacaoParcela = {
  A_VENCER: 'A_VENCER',
  PAGA: 'PAGA',
  VENCIDA: 'VENCIDA',
} as const;
export type SituacaoParcela = (typeof SituacaoParcela)[keyof typeof SituacaoParcela];

export const TipoNotificacao = {
  LEMBRETE: 'LEMBRETE',
  FORMAL: 'FORMAL',
} as const;
export type TipoNotificacao = (typeof TipoNotificacao)[keyof typeof TipoNotificacao];

export const CanalMensagem = {
  EMAIL: 'EMAIL',
  WHATSAPP: 'WHATSAPP',
  OUTBOX: 'OUTBOX',
} as const;
export type CanalMensagem = (typeof CanalMensagem)[keyof typeof CanalMensagem];

export const FormaPagamento = {
  BOLETO: 'BOLETO',
  PIX: 'PIX',
  DEPOSITO: 'DEPOSITO',
} as const;
export type FormaPagamento = (typeof FormaPagamento)[keyof typeof FormaPagamento];

export const TipoAndamento = {
  RECEBIMENTO: 'RECEBIMENTO',
  AJUIZAMENTO: 'AJUIZAMENTO',
  CITACAO: 'CITACAO',
  ACORDO_JUDICIAL: 'ACORDO_JUDICIAL',
  QUITACAO: 'QUITACAO',
  EXTINCAO: 'EXTINCAO',
  OUTRO: 'OUTRO',
} as const;
export type TipoAndamento = (typeof TipoAndamento)[keyof typeof TipoAndamento];
