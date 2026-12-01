import {
  lerCsv,
  lerPlanilha,
  normalizarCompetencia,
  normalizarData,
  normalizarUnidade,
  normalizarValor,
} from './planilha';

describe('leitura da planilha', () => {
  it('normaliza os formatos usuais da administradora', () => {
    expect(normalizarUnidade(' c203 ')).toBe('C-203');
    expect(normalizarUnidade('B-110')).toBe('B-110');
    expect(normalizarCompetencia('08/2026')).toBe('2026-08');
    expect(normalizarCompetencia('ago/2026')).toBe('2026-08');
    expect(normalizarCompetencia('Agosto/2026')).toBe('2026-08');
    expect(normalizarCompetencia('2026-8')).toBe('2026-08');
    expect(normalizarCompetencia('202608')).toBe('2026-08');
    expect(normalizarCompetencia('01/08/2026')).toBe('2026-08');
    expect(normalizarCompetencia(new Date(Date.UTC(2026, 7, 1)))).toBe('2026-08');
    expect(normalizarData('10/08/2026')).toBe('2026-08-10');
    expect(normalizarData(46244)).toBe('2026-08-10'); // número serial do Excel
    expect(normalizarData(new Date(Date.UTC(2026, 7, 10)))).toBe('2026-08-10');
    expect(normalizarValor('430,00')).toBe('430.00');
    expect(normalizarValor('1.430,5')).toBe('1430.50');
    expect(normalizarValor(430)).toBe('430.00');
    expect(normalizarValor('abc')).toBe('abc');
  });

  it('lê CSV com ";" ou "," e aspas', () => {
    expect(lerCsv('a;b\n"x;1";2')).toEqual([
      ['a', 'b'],
      ['x;1', '2'],
    ]);
    expect(lerCsv(`${String.fromCharCode(0xfeff)}a,b\r\n1,"2,5"`)).toEqual([
      ['a', 'b'],
      ['1', '2,5'],
    ]);
  });

  it('ignora linhas em branco e numera as linhas pela planilha', async () => {
    const csv =
      'Unidade;Competência;Vencimento;Valor\nC-203;08/2026;10/08/2026;430,00\n;;;\nA-102;11/2026;10/11/2026;430';
    const linhas = await lerPlanilha(Buffer.from(csv), 'taxas.csv');
    expect(linhas.map((l) => [l.linha, l.unidade])).toEqual([
      [2, 'C-203'],
      [4, 'A-102'],
    ]);
  });

  it('recusa formato desconhecido e xlsx corrompido', async () => {
    await expect(lerPlanilha(Buffer.from('x'), 'taxas.pdf')).rejects.toThrow(/\.xlsx ou \.csv/);
    await expect(lerPlanilha(Buffer.from('PK...'), 'taxas.xlsx')).rejects.toThrow(/Não foi possível ler/);
  });
});
