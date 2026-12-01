/**
 * MOTOR DE CÁLCULO (RGN01, ADR02). Função pura: mesma entrada, mesmo resultado.
 * Usado pela API (telas, notificações e dossiê) e testado isoladamente.
 *
 * Por taxa (art. 1.336, § 1º, do CC):
 *   correção = valor × INPC acumulado da competência até a data de cálculo
 *   base     = valor + correção
 *   multa    = base × percentual de multa
 *   juros    = base × (juros mensais ÷ 30) × dias de atraso (pro rata die, desde o vencimento)
 *   total    = base + multa + juros
 * Cada componente é arredondado em 2 casas, meio para cima.
 */
import { arred2, D, Dec, dec, ValorEntrada } from '../dinheiro';
import { competenciaDe, DataISO, diasEntre, somarCompetencia } from '../datas';

export interface ParametrosEncargos {
  /** fração: 0.02 = 2% */
  percentualMulta: ValorEntrada;
  /** fração ao mês: 0.01 = 1% */
  jurosMensal: ValorEntrada;
}

/** Série do índice: competência "AAAA-MM" → variação mensal em fração (0.002 = 0,2%). */
export type SerieIndice = Record<string, ValorEntrada>;

export interface TaxaParaCalculo {
  competencia: string;
  vencimento: DataISO;
  valor: ValorEntrada;
}

export interface FatorCorrecao {
  /** Variação acumulada em fração, arredondada em 6 casas. */
  fator: Dec;
  /** true quando algum mês exigido ainda não foi publicado (CA02.2). */
  provisorio: boolean;
  /** Meses exigidos e ainda não publicados. */
  mesesFaltantes: string[];
  /** Último mês do intervalo (mês anterior ao da data de cálculo). */
  ateCompetencia: string;
}

export interface MemoriaTaxa {
  competencia: string;
  vencimento: DataISO;
  dias: number;
  valor: string;
  /** Variação acumulada do índice, em fração com 6 casas ("0.012000"). */
  indiceAcumulado: string;
  correcao: string;
  base: string;
  multa: string;
  juros: string;
  total: string;
  provisorio: boolean;
  mesesFaltantes: string[];
}

export interface MemoriaDebito {
  dataCalculo: DataISO;
  taxas: MemoriaTaxa[];
  totalOriginal: string;
  totalCorrecao: string;
  totalMulta: string;
  totalJuros: string;
  total: string;
  provisorio: boolean;
  /** Dias de atraso da taxa mais antiga (RGN02). */
  diasMaisAntiga: number;
}

/**
 * Variação acumulada do índice da competência da taxa até o mês anterior ao da data
 * de cálculo (inclusive). Ex.: taxa de ago/2026 calculada em 01/12/2026 → ago a nov.
 * Mês não publicado: usa o último índice disponível e marca o cálculo como provisório.
 */
export function fatorAcumulado(serie: SerieIndice, competencia: string, dataCalculo: DataISO): FatorCorrecao {
  const ate = somarCompetencia(competenciaDe(dataCalculo), -1);
  let produto = new D(1);
  const faltantes: string[] = [];
  let ultimaConhecida: Dec | null = ultimaVariacaoAte(serie, somarCompetencia(competencia, -1));
  for (let c = competencia; c <= ate; c = somarCompetencia(c, 1)) {
    const v = serie[c];
    if (v !== undefined && v !== null && v !== '') {
      ultimaConhecida = dec(v);
      produto = produto.times(new D(1).plus(ultimaConhecida));
    } else {
      faltantes.push(c);
      if (ultimaConhecida) produto = produto.times(new D(1).plus(ultimaConhecida));
    }
  }
  return {
    fator: produto.minus(1).toDecimalPlaces(6, D.ROUND_HALF_UP),
    provisorio: faltantes.length > 0,
    mesesFaltantes: faltantes,
    ateCompetencia: ate,
  };
}

function ultimaVariacaoAte(serie: SerieIndice, competencia: string): Dec | null {
  const chaves = Object.keys(serie)
    .filter((c) => c <= competencia && serie[c] !== undefined && serie[c] !== null && serie[c] !== '')
    .sort();
  return chaves.length ? dec(serie[chaves[chaves.length - 1]]) : null;
}

export function calcularTaxa(
  taxa: TaxaParaCalculo,
  params: ParametrosEncargos,
  serie: SerieIndice,
  dataCalculo: DataISO,
): MemoriaTaxa {
  const valor = arred2(taxa.valor);
  const dias = Math.max(0, diasEntre(taxa.vencimento, dataCalculo));
  const zero = new D(0);
  if (dias === 0) {
    // Taxa ainda não vencida (ou vencendo hoje): sem encargos.
    return montar(taxa, dias, valor, zero, zero, zero, zero, valor, false, []);
  }
  const f = fatorAcumulado(serie, taxa.competencia, dataCalculo);
  const correcao = arred2(valor.times(f.fator));
  const base = valor.plus(correcao);
  const multa = arred2(base.times(dec(params.percentualMulta)));
  const juros = arred2(base.times(dec(params.jurosMensal)).div(30).times(dias));
  const total = base.plus(multa).plus(juros);
  return montar(taxa, dias, valor, f.fator, correcao, multa, juros, total, f.provisorio, f.mesesFaltantes);
}

function montar(
  taxa: TaxaParaCalculo,
  dias: number,
  valor: Dec,
  fator: Dec,
  correcao: Dec,
  multa: Dec,
  juros: Dec,
  total: Dec,
  provisorio: boolean,
  mesesFaltantes: string[],
): MemoriaTaxa {
  return {
    competencia: taxa.competencia,
    vencimento: taxa.vencimento,
    dias,
    valor: valor.toFixed(2),
    indiceAcumulado: fator.toFixed(6),
    correcao: correcao.toFixed(2),
    base: valor.plus(correcao).toFixed(2),
    multa: multa.toFixed(2),
    juros: juros.toFixed(2),
    total: total.toFixed(2),
    provisorio,
    mesesFaltantes,
  };
}

export function calcularDebito(
  taxas: TaxaParaCalculo[],
  params: ParametrosEncargos,
  serie: SerieIndice,
  dataCalculo: DataISO,
): MemoriaDebito {
  const ordenadas = [...taxas].sort((a, b) => a.competencia.localeCompare(b.competencia));
  const memorias = ordenadas.map((t) => calcularTaxa(t, params, serie, dataCalculo));
  const soma = (campo: keyof Pick<MemoriaTaxa, 'valor' | 'correcao' | 'multa' | 'juros' | 'total'>) =>
    memorias.reduce((acc, m) => acc.plus(m[campo]), new D(0)).toFixed(2);
  return {
    dataCalculo,
    taxas: memorias,
    totalOriginal: soma('valor'),
    totalCorrecao: soma('correcao'),
    totalMulta: soma('multa'),
    totalJuros: soma('juros'),
    total: soma('total'),
    provisorio: memorias.some((m) => m.provisorio),
    diasMaisAntiga: memorias.reduce((mx, m) => Math.max(mx, m.dias), 0),
  };
}

/**
 * Saldo devedor depois dos pagamentos fora de acordo (CA07.2) ou dos pagamentos feitos
 * num acordo rompido (RGN04): débito atualizado na data menos o total pago, nunca negativo.
 */
export function saldoDevedor(debitoAtualizado: ValorEntrada, totalPago: ValorEntrada): string {
  const saldo = arred2(debitoAtualizado).minus(arred2(totalPago));
  return (saldo.isNegative() ? new D(0) : saldo).toFixed(2);
}

/** RGN05: o valor pago cobre o débito atualizado na data? */
export function cobreDebito(valorPago: ValorEntrada, debitoAtualizado: ValorEntrada): boolean {
  return arred2(valorPago).greaterThanOrEqualTo(arred2(debitoAtualizado));
}
