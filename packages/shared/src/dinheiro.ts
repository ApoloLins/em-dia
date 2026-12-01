import Decimal from 'decimal.js';

/**
 * Aritmética monetária. Nunca usar float para dinheiro: 430 × 0,0085 = 3,655 vira
 * 3,6549999… em ponto flutuante e arredondaria para 3,65 em vez de 3,66.
 */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;
export type ValorEntrada = Dec | number | string;

export function dec(v: ValorEntrada): Dec {
  return v instanceof D ? v : new D(v);
}

/** Arredonda em 2 casas, meio para cima (RGN01). */
export function arred2(v: ValorEntrada): Dec {
  return dec(v).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Soma uma lista de valores monetários. */
export function somar(valores: ValorEntrada[]): Dec {
  return valores.reduce<Dec>((acc, v) => acc.plus(dec(v)), new D(0));
}

/** Serializa para string com 2 casas ("1805.21"), formato usado na API. */
export function paraString2(v: ValorEntrada): string {
  return arred2(v).toFixed(2);
}

/** Formata em reais: "R$ 1.805,21". */
export function brl(v: ValorEntrada): string {
  const s = arred2(v).toFixed(2);
  const negativo = s.startsWith('-');
  const [int, frac] = s.replace('-', '').split('.');
  const milhar = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negativo ? '-' : ''}R$ ${milhar},${frac}`;
}

/** Converte texto digitado ("1.805,21", "1805.21", "R$ 1.805,21") em Decimal. */
export function lerValorBR(texto: string): Dec | null {
  const limpo = texto.replace(/R\$\s?/i, '').trim();
  if (!limpo) return null;
  let normalizado = limpo;
  if (limpo.includes(',')) normalizado = limpo.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalizado)) return null;
  return new D(normalizado);
}
