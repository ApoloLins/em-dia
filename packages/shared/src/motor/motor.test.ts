/**
 * TESTES OBRIGATÓRIOS DO MOTOR (enunciado, seção 6), com data de cálculo 01/12/2026,
 * taxa de R$ 430,00 com vencimento no dia 10 e o INPC acumulado de demonstração:
 * 2026-08: 1,2%; 2026-09: 0,85%; 2026-10: 0,5%; 2026-11: 0,2%.
 */
import { describe, expect, it } from 'vitest';
import { D } from '../dinheiro';
import {
  calcularDebito,
  calcularTaxa,
  cobreDebito,
  fatorAcumulado,
  saldoDevedor,
  SerieIndice,
} from './calculo';
import { simularAcordo } from './acordo';

const DATA = '2026-12-01';
const PARAMS = { percentualMulta: '0.02', jurosMensal: '0.01' };
const ACORDO = { entradaMinima: '0.20', maxParcelas: 12, parcelaMinima: '150.00' };

/** Variações mensais que reproduzem exatamente os acumulados de demonstração. */
function serieDemo(): SerieIndice {
  const acumulado: Record<string, string> = {
    '2026-08': '0.012',
    '2026-09': '0.0085',
    '2026-10': '0.005',
    '2026-11': '0.002',
  };
  const comps = Object.keys(acumulado).sort();
  const serie: SerieIndice = {};
  comps.forEach((c, i) => {
    const acc = new D(1).plus(acumulado[c]);
    const prox = i + 1 < comps.length ? new D(1).plus(acumulado[comps[i + 1]]) : new D(1);
    serie[c] = acc.div(prox).minus(1).toDecimalPlaces(8).toFixed(8);
  });
  return serie;
}

const TAXAS_C203 = ['2026-08', '2026-09', '2026-10', '2026-11'].map((c) => ({
  competencia: c,
  vencimento: `${c}-10`,
  valor: '430.00',
}));

describe('RGN01 · taxa de ago/2026 (CA02.1)', () => {
  const m = calcularTaxa(TAXAS_C203[0], PARAMS, serieDemo(), DATA);

  it('conta 113 dias de atraso', () => expect(m.dias).toBe(113));
  it('correção de R$ 5,16', () => expect(m.correcao).toBe('5.16'));
  it('multa de R$ 8,70', () => expect(m.multa).toBe('8.70'));
  it('juros de R$ 16,39', () => expect(m.juros).toBe('16.39'));
  it('total de R$ 460,25', () => expect(m.total).toBe('460.25'));
  it('não é provisório quando todos os meses foram publicados', () => expect(m.provisorio).toBe(false));
});

describe('RGN01 · débito da unidade C-203 (ago a nov/2026)', () => {
  const d = calcularDebito(TAXAS_C203, PARAMS, serieDemo(), DATA);

  it('total de R$ 1.805,21', () => expect(d.total).toBe('1805.21'));
  it('memória de cálculo de cada taxa', () => {
    expect(d.taxas.map((t) => t.total)).toEqual(['460.25', '454.18', '448.28', '442.50']);
    // set/2026: 430 × 0,85% = 3,655 → 3,66 (meio para cima; em float daria 3,65)
    expect(d.taxas[1].correcao).toBe('3.66');
  });
  it('totais por componente e taxa mais antiga', () => {
    expect(d.totalOriginal).toBe('1720.00');
    expect(
      new D(d.totalOriginal).plus(d.totalCorrecao).plus(d.totalMulta).plus(d.totalJuros).toFixed(2),
    ).toBe(d.total);
    expect(d.diasMaisAntiga).toBe(113);
  });
});

describe('RGN03 · acordo sobre R$ 1.805,21', () => {
  it('20% e 6 parcelas: entrada de R$ 361,04 e parcelas de R$ 240,70', () => {
    const s = simularAcordo(
      { debito: '1805.21', percentualEntrada: '0.20', numeroParcelas: 6, dataEntrada: '2026-12-10' },
      ACORDO,
    );
    expect(s.valida).toBe(true);
    expect(s.valorEntrada).toBe('361.04');
    expect(s.valorParcela).toBe('240.70');
  });

  it('a última parcela é ajustada para a soma fechar exatamente com o débito', () => {
    const s = simularAcordo(
      { debito: '1805.21', percentualEntrada: '0.20', numeroParcelas: 6, dataEntrada: '2026-12-10' },
      ACORDO,
    );
    // 1.805,21 − 361,04 = 1.444,17; 5 × 240,70 = 1.203,50; última = 240,67
    expect(s.valorUltimaParcela).toBe('240.67');
    const soma = s.parcelas.reduce((acc, p) => acc.plus(p.valor), new D(0));
    expect(soma.toFixed(2)).toBe('1805.21');
    expect(s.parcelas.map((p) => p.vencimento)).toEqual([
      '2026-12-10',
      '2027-01-10',
      '2027-02-10',
      '2027-03-10',
      '2027-04-10',
      '2027-05-10',
      '2027-06-10',
    ]);
    expect(s.parcelas[1].rotulo).toBe('1/6');
  });

  it('entrada de 10%: recusada com a mensagem da regra', () => {
    const s = simularAcordo(
      { debito: '1805.21', percentualEntrada: '0.10', numeroParcelas: 6, dataEntrada: '2026-12-10' },
      ACORDO,
    );
    expect(s.valida).toBe(false);
    expect(s.violacoes.map((v) => v.mensagem)).toContain('A entrada mínima é de 20% do débito (R$ 361,04).');
  });

  it('mais de 12 parcelas e parcela menor que R$ 150,00 (CA05.2)', () => {
    const s = simularAcordo(
      { debito: '1805.21', percentualEntrada: '0.20', numeroParcelas: 13, dataEntrada: '2026-12-10' },
      ACORDO,
    );
    expect(s.violacoes.map((v) => v.regra).sort()).toEqual(['MAX_PARCELAS', 'PARCELA_MINIMA']);
    expect(s.violacoes.map((v) => v.mensagem)).toEqual(
      expect.arrayContaining([
        'O parcelamento aceita no máximo 12 parcelas.',
        'Cada parcela precisa ser de pelo menos R$ 150,00.',
      ]),
    );
  });

  it('recusa zero parcelas, entrada igual ao débito e data de entrada no passado', () => {
    const zero = simularAcordo(
      { debito: '1000', percentualEntrada: '0.20', numeroParcelas: 0, dataEntrada: '2026-12-10' },
      ACORDO,
    );
    expect(zero.violacoes.map((v) => v.regra)).toContain('PARCELAS_INVALIDAS');
    expect(zero.parcelas).toHaveLength(1);
    const total = simularAcordo(
      { debito: '1000', percentualEntrada: '1', numeroParcelas: 2, dataEntrada: '2026-11-30' },
      ACORDO,
      '2026-12-01',
    );
    expect(total.violacoes.map((v) => v.regra)).toEqual(
      expect.arrayContaining(['PARCELAS_INVALIDAS', 'DATA_ENTRADA']),
    );
  });
});

describe('CA02.2 · índice do mês ainda não publicado', () => {
  it('usa o último índice disponível e marca o cálculo como provisório', () => {
    const serie = serieDemo();
    delete serie['2026-11'];
    const m = calcularTaxa(TAXAS_C203[0], PARAMS, serie, DATA);
    expect(m.provisorio).toBe(true);
    expect(m.mesesFaltantes).toEqual(['2026-11']);
    // nov/2026 estimado com a variação de out/2026
    const f = fatorAcumulado(serie, '2026-08', DATA);
    const esperado = new D(1)
      .plus(serie['2026-08'])
      .times(new D(1).plus(serie['2026-09']))
      .times(new D(1).plus(serie['2026-10']).pow(2))
      .minus(1)
      .toDecimalPlaces(6);
    expect(f.fator.toFixed(6)).toBe(esperado.toFixed(6));
    expect(calcularDebito(TAXAS_C203, PARAMS, serie, DATA).provisorio).toBe(true);
  });

  it('sem nenhum índice publicado: correção zero e cálculo provisório', () => {
    const m = calcularTaxa(TAXAS_C203[0], PARAMS, {}, DATA);
    expect(m.correcao).toBe('0.00');
    expect(m.provisorio).toBe(true);
    expect(m.mesesFaltantes).toHaveLength(4);
  });

  it('usa índice anterior à competência quando o próprio mês da taxa ainda não saiu', () => {
    const f = fatorAcumulado({ '2026-10': '0.005' }, '2026-11', DATA);
    expect(f.fator.toFixed(6)).toBe('0.005000');
    expect(f.provisorio).toBe(true);
    expect(f.ateCompetencia).toBe('2026-11');
  });
});

describe('casos-limite', () => {
  it('taxa ainda não vencida não tem encargos', () => {
    const m = calcularTaxa(
      { competencia: '2026-12', vencimento: '2026-12-10', valor: 430 },
      PARAMS,
      {},
      DATA,
    );
    expect(m).toMatchObject({ dias: 0, correcao: '0.00', multa: '0.00', juros: '0.00', total: '430.00' });
  });

  it('saldo devedor e cobertura do débito (CA07.1, CA07.2, RGN05)', () => {
    expect(saldoDevedor('1805.21', '500')).toBe('1305.21');
    expect(saldoDevedor('100', '150')).toBe('0.00');
    expect(cobreDebito('1805.21', '1805.21')).toBe(true);
    expect(cobreDebito('1805.20', '1805.21')).toBe(false);
  });

  it('débito sem taxas é zero', () => {
    const d = calcularDebito([], PARAMS, {}, DATA);
    expect(d).toMatchObject({ total: '0.00', diasMaisAntiga: 0, provisorio: false });
  });
});
