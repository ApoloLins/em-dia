/** Chamadas do navegador pelo proxy /api do próprio domínio do web (cookie de primeira parte). */
export type RespostaCliente<T> =
  { ok: true; data: T } | { ok: false; status: number; codigo?: string; mensagem: string };

export async function apiPost<T = unknown>(caminho: string, corpo?: unknown): Promise<RespostaCliente<T>> {
  try {
    const r = await fetch(`/api${caminho}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok)
      return {
        ok: false,
        status: r.status,
        codigo: j.codigo,
        mensagem: j.mensagem ?? 'Não foi possível concluir.',
      };
    return { ok: true, data: j as T };
  } catch {
    return { ok: false, status: 0, mensagem: 'Sem conexão com o servidor. Tente de novo.' };
  }
}
