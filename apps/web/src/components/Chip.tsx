import { Situacao, SITUACAO_UI } from '@emdia/shared';

export function Chip({ s }: { s: Situacao }) {
  const u = SITUACAO_UI[s];
  return <span className={`chip ${u.classe}`}>{u.rotulo}</span>;
}
