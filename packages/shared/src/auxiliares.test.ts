import { describe, expect, it } from 'vitest';
import {
  brl,
  competenciaDe,
  dataNoFuso,
  ehCompetencia,
  ehDataISO,
  hoje,
  lerDataBR,
  linhaImportacaoSchema,
  loginSchema,
  mascararCpf,
  mascararEmail,
  mascararTelefone,
  paraString2,
  rotuloCompetencia,
  SITUACAO_UI,
  SITUACOES_ATIVAS,
  somar,
  somarCompetencia,
  somarDias,
} from './index';

describe('auxiliares de dinheiro e datas', () => {
  it('soma e serializa valores', () => {
    expect(paraString2(somar(['460.25', '454.18', '448.28', '442.50']))).toBe('1805.21');
    expect(brl('-10.5')).toBe('-R$ 10,50');
    expect(brl('1234567.891')).toBe('R$ 1.234.567,89');
  });

  it('valida datas e competências', () => {
    expect(ehDataISO('2026-02-29')).toBe(false);
    expect(ehDataISO('2028-02-29')).toBe(true);
    expect(ehDataISO('01/12/2026')).toBe(false);
    expect(ehCompetencia('2026-13')).toBe(false);
    expect(ehCompetencia('2026-08')).toBe(true);
    expect(competenciaDe('2026-08-10')).toBe('2026-08');
    expect(somarCompetencia('2026-12', 1)).toBe('2027-01');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(lerDataBR('2026-12-10')).toBe('2026-12-10');
    expect(lerDataBR('texto')).toBeNull();
  });

  it('usa o fuso de Recife para a data de hoje', () => {
    // 01/12/2026 02:00 UTC ainda é 30/11 em Recife (UTC-3)
    expect(dataNoFuso(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11-30');
    expect(hoje('data-invalida')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('rotula competências e situações', () => {
    expect(rotuloCompetencia('2026-08')).toBe('ago/2026');
    expect(SITUACAO_UI.QUITADA.classe).toBe('s-quitada');
    expect(SITUACOES_ATIVAS).not.toContain('QUITADA');
    expect(SITUACOES_ATIVAS).not.toContain('ENCERRADA');
  });
});

describe('mascaramento: casos-limite', () => {
  it('trata vazios e formatos inválidos', () => {
    expect(mascararEmail(null)).toBe('');
    expect(mascararEmail('semarroba')).toBe('*****');
    expect(mascararTelefone(undefined)).toBe('');
    expect(mascararTelefone('1234')).toBe('****');
    expect(mascararCpf('111.222.333-96')).toBe('***.222.***-**');
    expect(mascararCpf('123')).toBe('***.***.***-**');
    expect(mascararCpf(null)).toBe('');
  });
});

describe('schemas', () => {
  it('normaliza o login', () => {
    expect(loginSchema.parse({ email: ' Sindica@EmDia.dev ', senha: 'x' }).email).toBe('sindica@emdia.dev');
    expect(loginSchema.safeParse({ email: 'x', senha: '' }).success).toBe(false);
  });

  it('valida a linha da planilha de importação', () => {
    const ok = linhaImportacaoSchema.safeParse({
      unidade: 'c-203',
      competencia: '2026-08',
      vencimento: '2026-08-10',
      valor: 430,
    });
    expect(ok.success && ok.data.unidade).toBe('C-203');
    expect(ok.success && ok.data.valor).toBe('430');
    expect(
      linhaImportacaoSchema.safeParse({
        unidade: 'G999',
        competencia: '2026-8',
        vencimento: 'x',
        valor: 'abc',
      }).success,
    ).toBe(false);
  });
});
