/**
 * Leitura da planilha da administradora (.xlsx ou .csv) com as colunas
 * unidade, competência, vencimento e valor. Funções puras, testadas em planilha.spec.ts.
 */
import ExcelJS from 'exceljs';
import { lerDataBR, lerValorBR, MESES_ABREV } from '@emdia/shared';
import { invalido } from '../comum/erros';

export interface LinhaBruta {
  /** Número da linha na planilha (cabeçalho = 1). */
  linha: number;
  unidade: string;
  competencia: string;
  vencimento: string;
  valor: string;
}

const COLUNAS = ['unidade', 'competencia', 'vencimento', 'valor'] as const;

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

/** Data do Excel: objeto Date (UTC) ou número serial (dias desde 30/12/1899). */
function dataDeExcel(v: Date | number): string {
  const d = typeof v === 'number' ? new Date(Date.UTC(1899, 11, 30) + v * 86_400_000) : v;
  return d.toISOString().slice(0, 10);
}

export function normalizarUnidade(v: unknown): string {
  const s = String(v ?? '')
    .trim()
    .toUpperCase();
  const m = s.match(/^([A-Z])\s*-?\s*(\d{3})$/);
  return m ? `${m[1]}-${m[2]}` : s;
}

export function normalizarCompetencia(v: unknown): string {
  if (v instanceof Date) return dataDeExcel(v).slice(0, 7);
  const s = semAcento(String(v ?? ''));
  let m = s.match(/^(\d{4})-(\d{1,2})(-\d{1,2})?$/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = s.match(/^([a-z]{3})[a-z]*\/(\d{4})$/);
  if (m && MESES_ABREV.includes(m[1]))
    return `${m[2]}-${String(MESES_ABREV.indexOf(m[1]) + 1).padStart(2, '0')}`;
  m = s.match(/^(\d{4})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}`;
  m = s.match(/^\d{1,2}\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  return s;
}

export function normalizarData(v: unknown): string {
  if (v instanceof Date) return dataDeExcel(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) return dataDeExcel(v);
  const s = String(v ?? '').trim();
  return lerDataBR(s) ?? s;
}

export function normalizarValor(v: unknown): string {
  if (typeof v === 'number') return v.toFixed(2);
  const d = lerValorBR(String(v ?? ''));
  return d ? d.toFixed(2) : String(v ?? '').trim();
}

/** Valor primitivo de uma célula do exceljs (texto rico, fórmula, hiperlink, data). */
function valorCelula(c: ExcelJS.CellValue): unknown {
  if (c === null || c === undefined) return '';
  if (c instanceof Date || typeof c !== 'object') return c;
  if ('result' in c) return valorCelula(c.result as ExcelJS.CellValue);
  if ('richText' in c) return c.richText.map((r) => r.text).join('');
  if ('text' in c) return c.text;
  return String(c);
}

function mapearCabecalho(cabecalho: unknown[]): Record<(typeof COLUNAS)[number], number> {
  const nomes = cabecalho.map((h) => semAcento(String(h ?? '')));
  const mapa = {} as Record<(typeof COLUNAS)[number], number>;
  const faltando: string[] = [];
  for (const col of COLUNAS) {
    const i = nomes.indexOf(col);
    if (i < 0) faltando.push(col);
    else mapa[col] = i;
  }
  if (faltando.length) {
    throw invalido(
      'PLANILHA_INVALIDA',
      `A planilha precisa das colunas unidade, competência, vencimento e valor. Faltando: ${faltando.join(', ')}.`,
    );
  }
  return mapa;
}

function montarLinhas(matriz: unknown[][]): LinhaBruta[] {
  if (matriz.length === 0) throw invalido('PLANILHA_VAZIA', 'A planilha está vazia.');
  const mapa = mapearCabecalho(matriz[0]);
  const out: LinhaBruta[] = [];
  matriz.slice(1).forEach((cols, i) => {
    if (cols.every((c) => String(c ?? '').trim() === '')) return; // linha em branco
    out.push({
      linha: i + 2,
      unidade: normalizarUnidade(cols[mapa.unidade]),
      competencia: normalizarCompetencia(cols[mapa.competencia]),
      vencimento: normalizarData(cols[mapa.vencimento]),
      valor: normalizarValor(cols[mapa.valor]),
    });
  });
  return out;
}

/** CSV com separador ";" (Excel em português) ou ",", com aspas opcionais. */
export function lerCsv(texto: string): unknown[][] {
  // Remove a marca de ordem de bytes (BOM, U+FEFF) que o Excel grava no início do CSV.
  const limpo = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
  const primeira = limpo.split(/\r?\n/)[0] ?? '';
  const sep = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) ? ';' : ',';
  return limpo
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => {
      const cols: string[] = [];
      let atual = '';
      let aspas = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (ch === '"') {
          if (aspas && l[i + 1] === '"') {
            atual += '"';
            i++;
          } else aspas = !aspas;
        } else if (ch === sep && !aspas) {
          cols.push(atual);
          atual = '';
        } else atual += ch;
      }
      cols.push(atual);
      return cols.map((c) => c.trim());
    });
}

export async function lerPlanilha(conteudo: Buffer, nomeArquivo: string): Promise<LinhaBruta[]> {
  const ehXlsx = /\.xlsx$/i.test(nomeArquivo) || (conteudo[0] === 0x50 && conteudo[1] === 0x4b); // "PK" (zip)
  if (ehXlsx) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(conteudo as unknown as ExcelJS.Buffer);
    } catch {
      throw invalido('PLANILHA_INVALIDA', 'Não foi possível ler o arquivo .xlsx.');
    }
    const ws = wb.worksheets[0];
    if (!ws) throw invalido('PLANILHA_VAZIA', 'A planilha está vazia.');
    const matriz: unknown[][] = [];
    ws.eachRow({ includeEmpty: false }, (row) => {
      const valores = (row.values as ExcelJS.CellValue[]).slice(1).map(valorCelula);
      matriz.push(valores);
    });
    return montarLinhas(matriz);
  }
  if (!/\.(csv|txt)$/i.test(nomeArquivo)) throw invalido('FORMATO', 'Envie um arquivo .xlsx ou .csv.');
  return montarLinhas(lerCsv(conteudo.toString('utf8')));
}
