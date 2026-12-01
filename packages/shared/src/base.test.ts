import { describe, expect, it } from 'vitest';
import {
  arred2,
  brl,
  diasEntre,
  formatarData,
  hoje,
  intervaloCompetencias,
  lerDataBR,
  lerValorBR,
  mascararEmail,
  mascararTelefone,
  somarDiasUteis,
  somarMeses,
} from './index';

describe('dinheiro', () => {
  it('arredonda meio para cima em 2 casas (430 × 0,0085 = 3,655 → 3,66)', () => {
    expect(arred2('3.655').toFixed(2)).toBe('3.66');
    expect(arred2(430).times('0.0085').toFixed(3)).toBe('3.655');
  });
  it('formata em reais', () => {
    expect(brl('1805.21')).toBe('R$ 1.805,21');
    expect(brl(0)).toBe('R$ 0,00');
  });
  it('lê valores digitados em formato brasileiro', () => {
    expect(lerValorBR('1.805,21')?.toFixed(2)).toBe('1805.21');
    expect(lerValorBR('R$ 361,04')?.toFixed(2)).toBe('361.04');
    expect(lerValorBR('abc')).toBeNull();
  });
});

describe('datas', () => {
  it('conta 113 dias entre 10/08/2026 e 01/12/2026 (CA02.1)', () => {
    expect(diasEntre('2026-08-10', '2026-12-01')).toBe(113);
  });
  it('usa a data fixa de demonstração quando informada', () => {
    expect(hoje('2026-12-01')).toBe('2026-12-01');
  });
  it('soma meses e dias úteis', () => {
    expect(somarMeses('2026-12-10', 1)).toBe('2027-01-10');
    expect(somarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(somarDiasUteis('2026-11-28', 5)).toBe('2026-12-04');
  });
  it('lista competências e converte formatos', () => {
    expect(intervaloCompetencias('2026-11', '2027-01')).toEqual(['2026-11', '2026-12', '2027-01']);
    expect(formatarData('2026-12-01')).toBe('01/12/2026');
    expect(lerDataBR('10/12/2026')).toBe('2026-12-10');
    expect(lerDataBR('31/02/2026')).toBeNull();
  });
});

describe('mascaramento de contatos', () => {
  it('segue o formato do protótipo', () => {
    expect(mascararEmail('rafael.nunes@email.com')).toBe('r*****@email.com');
    expect(mascararTelefone('+55 81 99876-1203')).toBe('(81) 9****-1203');
  });
});
