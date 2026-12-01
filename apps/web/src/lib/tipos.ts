import type { MemoriaDebito, Situacao } from '@emdia/shared';

export interface Memoria extends MemoriaDebito {
  totalPago: string;
  saldo: string;
  acordo: { parcelasEmAberto: string } | null;
}

export interface Parcela {
  id?: string;
  numero: number;
  vencimento: string;
  valor: string;
  situacao: 'A_VENCER' | 'PAGA' | 'VENCIDA';
}

export interface MeuDebito {
  emDia: boolean;
  hoje: string;
  unidade: string;
  primeiroNome: string;
  situacao: Situacao;
  memoria: Memoria;
  parametros: { entradaMinima: string; maxParcelas: number; parcelaMinima: string; prazo: number };
  proposta: {
    situacao: 'PENDENTE' | 'APROVADA' | 'RECUSADA';
    valorEntrada: string;
    numeroParcelas: number;
    valorParcela: string;
    prazoResposta: string;
    motivoRecusa: string | null;
    parcelas: Parcela[];
  } | null;
}
