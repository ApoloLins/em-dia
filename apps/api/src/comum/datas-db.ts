import { DataISO } from '@emdia/shared';

/** Coluna DATE do Postgres ↔ data civil "AAAA-MM-DD" (sem fuso). */
export function paraDate(data: DataISO): Date {
  return new Date(`${data}T00:00:00.000Z`);
}

export function deDate(d: Date): DataISO {
  return d.toISOString().slice(0, 10);
}

/** Instante de uma data civil num horário de Recife (UTC-3), ex.: ("2026-09-09", "14:32"). */
export function instanteRecife(data: DataISO, hora = '12:00'): Date {
  return new Date(`${data}T${hora}:00-03:00`);
}
