/**
 * Simulação e validação da proposta de acordo (RGN03, CA05.2).
 * A mesma função roda no navegador (simulação em tempo real na TL05) e na API
 * (validação definitiva antes de registrar a proposta).
 */
import { arred2, brl, D, dec, ValorEntrada } from '../dinheiro';
import { DataISO, somarMeses } from '../datas';

export interface ParametrosAcordo {
  /** fração: 0.20 = 20% */
  entradaMinima: ValorEntrada;
  maxParcelas: number;
  parcelaMinima: ValorEntrada;
}

export interface PropostaParaSimular {
  debito: ValorEntrada;
  /** fração: 0.20 = 20% */
  percentualEntrada: ValorEntrada;
  numeroParcelas: number;
  dataEntrada: DataISO;
}

export interface ParcelaSimulada {
  /** 0 = entrada */
  numero: number;
  rotulo: string;
  vencimento: DataISO;
  valor: string;
}

export type RegraAcordo =
  'ENTRADA_MINIMA' | 'MAX_PARCELAS' | 'PARCELA_MINIMA' | 'PARCELAS_INVALIDAS' | 'DATA_ENTRADA';

export interface Violacao {
  regra: RegraAcordo;
  mensagem: string;
}

export interface SimulacaoAcordo {
  debito: string;
  percentualEntrada: string;
  valorEntrada: string;
  numeroParcelas: number;
  /** Valor exibido das parcelas ("6 × R$ 240,70"). */
  valorParcela: string;
  /** Última parcela ajustada para a soma fechar exatamente com o débito. */
  valorUltimaParcela: string;
  parcelas: ParcelaSimulada[];
  violacoes: Violacao[];
  valida: boolean;
}

function percentual(v: ValorEntrada): string {
  return `${dec(v).times(100).toDecimalPlaces(2).toString().replace('.', ',')}%`;
}

export function simularAcordo(
  p: PropostaParaSimular,
  params: ParametrosAcordo,
  hoje?: DataISO,
): SimulacaoAcordo {
  const debito = arred2(p.debito);
  const pct = dec(p.percentualEntrada);
  const n = Math.trunc(p.numeroParcelas);
  const valorEntrada = arred2(debito.times(pct));
  const restante = debito.minus(valorEntrada);
  const nValido = n >= 1;
  const valorParcela = nValido ? arred2(restante.div(n)) : new D(0);
  const valorUltima = nValido ? restante.minus(valorParcela.times(n - 1)) : new D(0);

  const violacoes: Violacao[] = [];
  if (pct.lessThan(dec(params.entradaMinima))) {
    violacoes.push({
      regra: 'ENTRADA_MINIMA',
      mensagem: `A entrada mínima é de ${percentual(params.entradaMinima)} do débito (${brl(
        arred2(debito.times(dec(params.entradaMinima))),
      )}).`,
    });
  }
  if (!nValido || pct.greaterThanOrEqualTo(1)) {
    violacoes.push({
      regra: 'PARCELAS_INVALIDAS',
      mensagem: 'Informe ao menos 1 parcela e uma entrada menor que o débito.',
    });
  }
  if (n > params.maxParcelas) {
    violacoes.push({
      regra: 'MAX_PARCELAS',
      mensagem: `O parcelamento aceita no máximo ${params.maxParcelas} parcelas.`,
    });
  }
  if (nValido && valorParcela.lessThan(arred2(params.parcelaMinima))) {
    violacoes.push({
      regra: 'PARCELA_MINIMA',
      mensagem: `Cada parcela precisa ser de pelo menos ${brl(params.parcelaMinima)}.`,
    });
  }
  if (hoje && p.dataEntrada < hoje) {
    violacoes.push({ regra: 'DATA_ENTRADA', mensagem: 'A data da entrada não pode ser anterior a hoje.' });
  }

  const parcelas: ParcelaSimulada[] = [
    { numero: 0, rotulo: 'Entrada', vencimento: p.dataEntrada, valor: valorEntrada.toFixed(2) },
  ];
  if (nValido) {
    for (let i = 1; i <= n; i++) {
      parcelas.push({
        numero: i,
        rotulo: `${i}/${n}`,
        vencimento: somarMeses(p.dataEntrada, i),
        valor: (i === n ? valorUltima : valorParcela).toFixed(2),
      });
    }
  }

  return {
    debito: debito.toFixed(2),
    percentualEntrada: pct.toFixed(4),
    valorEntrada: valorEntrada.toFixed(2),
    numeroParcelas: n,
    valorParcela: valorParcela.toFixed(2),
    valorUltimaParcela: valorUltima.toFixed(2),
    parcelas,
    violacoes,
    valida: violacoes.length === 0,
  };
}
