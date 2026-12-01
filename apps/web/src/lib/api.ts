import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

function base(): string {
  const u = (process.env.API_INTERNAL_URL || process.env.API_URL || 'http://localhost:4000')
    .trim()
    .replace(/\/$/, '');
  return /^https?:\/\//.test(u) ? u : `https://${u}`;
}

export type Resultado<T> = { ok: true; data: T } | { ok: false; status: number; mensagem: string };

/** Leitura nos Server Components: repassa o cookie de sessão à API. 401 → login. */
export async function apiGet<T>(caminho: string, loginEm401 = '/login'): Promise<Resultado<T>> {
  const jar = await cookies();
  const sessao = jar.get('emdia_sessao')?.value;
  try {
    const r = await fetch(`${base()}/api${caminho}`, {
      headers: sessao ? { cookie: `emdia_sessao=${sessao}` } : {},
      cache: 'no-store',
    });
    if (r.status === 401) redirect(loginEm401);
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, status: r.status, mensagem: corpo.mensagem ?? 'Erro ao carregar.' };
    return { ok: true, data: corpo as T };
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e) throw e; // redirect do Next
    return { ok: false, status: 503, mensagem: 'O servidor está acordando. Recarregue em alguns segundos.' };
  }
}
