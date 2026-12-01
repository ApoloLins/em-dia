import { D } from '@emdia/shared';
import { INPC_ACUMULADO_DEMO } from './dados';
import { codigosUnidades, variacoesMensaisDemo } from './seed';

describe('seed de demonstração', () => {
  it('gera 240 unidades únicas em 6 blocos, incluindo as do protótipo', () => {
    const codigos = codigosUnidades().map((u) => u.codigo);
    expect(codigos).toHaveLength(240);
    expect(new Set(codigos).size).toBe(240);
    for (const c of [
      'C-203',
      'A-101',
      'D-305',
      'B-402',
      'B-110',
      'E-207',
      'F-501',
      'B-201',
      'C-108',
      'A-309',
    ]) {
      expect(codigos).toContain(c);
    }
  });

  it('variações mensais reproduzem o INPC acumulado de demonstração', () => {
    const vs = variacoesMensaisDemo();
    for (let i = 0; i < vs.length; i++) {
      const acumulado = vs
        .slice(i)
        .reduce((acc, v) => acc.times(new D(1).plus(v.variacao)), new D(1))
        .minus(1);
      expect(acumulado.toDecimalPlaces(6).toNumber()).toBe(Number(INPC_ACUMULADO_DEMO[vs[i].competencia]));
    }
  });
});
