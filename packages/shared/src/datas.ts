/**
 * Datas de negócio. Todas as datas do domínio (vencimento, cálculo, parcelas) são
 * datas civis no fuso America/Recife (UTC-3, sem horário de verão), representadas
 * como string ISO "AAAA-MM-DD". Isso evita erros de dia causados por fuso horário.
 */

export const FUSO = 'America/Recife';
export type DataISO = string; // "AAAA-MM-DD"

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_COMPETENCIA = /^\d{4}-(0[1-9]|1[0-2])$/;

export function ehDataISO(s: string): boolean {
  if (!RE_DATA.test(s)) return false;
  const [a, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function ehCompetencia(s: string): boolean {
  return RE_COMPETENCIA.test(s);
}

function paraUTC(data: DataISO): number {
  const [a, m, d] = data.split('-').map(Number);
  return Date.UTC(a, m - 1, d);
}

/** Dias corridos entre duas datas civis (b - a). */
export function diasEntre(a: DataISO, b: DataISO): number {
  return Math.round((paraUTC(b) - paraUTC(a)) / 86_400_000);
}

export function somarDias(data: DataISO, dias: number): DataISO {
  return new Date(paraUTC(data) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** Soma meses mantendo o dia (limitado ao último dia do mês). */
export function somarMeses(data: DataISO, meses: number): DataISO {
  const [a, m, d] = data.split('-').map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDia));
  return alvo.toISOString().slice(0, 10);
}

/** Soma dias úteis (seg a sex). Feriados não são considerados nesta versão. */
export function somarDiasUteis(data: DataISO, dias: number): DataISO {
  let atual = data;
  let restantes = dias;
  while (restantes > 0) {
    atual = somarDias(atual, 1);
    const dow = new Date(paraUTC(atual)).getUTCDay();
    if (dow !== 0 && dow !== 6) restantes--;
  }
  return atual;
}

/** Competência "AAAA-MM" de uma data. */
export function competenciaDe(data: DataISO): string {
  return data.slice(0, 7);
}

/** Competência seguinte ou anterior. */
export function somarCompetencia(competencia: string, meses: number): string {
  return somarMeses(`${competencia}-01`, meses).slice(0, 7);
}

/** Lista de competências de `inicio` até `fim`, inclusive. */
export function intervaloCompetencias(inicio: string, fim: string): string[] {
  const out: string[] = [];
  let c = inicio;
  while (c <= fim) {
    out.push(c);
    c = somarCompetencia(c, 1);
  }
  return out;
}

/** Data de hoje no fuso de Recife, a partir de um instante. */
export function dataNoFuso(instante: Date = new Date()): DataISO {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
  return partes; // en-CA já produz AAAA-MM-DD
}

/**
 * Relógio do sistema. Em modo de demonstração (DEMO_TODAY definido) a data de
 * cálculo fica fixa, para o roteiro da apresentação sempre mostrar R$ 1.805,21.
 */
export function hoje(demoToday?: string | null): DataISO {
  if (demoToday && ehDataISO(demoToday)) return demoToday;
  return dataNoFuso();
}

/** "2026-12-01" -> "01/12/2026" */
export function formatarData(data: DataISO): string {
  const [a, m, d] = data.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

/** "01/12/2026" -> "2026-12-01" (ou null se inválida) */
export function lerDataBR(texto: string): DataISO | null {
  const m = texto.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return ehDataISO(texto.trim()) ? texto.trim() : null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return ehDataISO(iso) ? iso : null;
}
