import { apiGet } from './api';

export type PerfilInterno = 'SINDICO' | 'ADMINISTRADORA' | 'ADVOGADO';

/** Perfil da sessão atual (redireciona ao login se não houver sessão). */
export async function perfilAtual(): Promise<PerfilInterno | null> {
  const r = await apiGet<{ perfil: string }>('/auth/me');
  return r.ok ? (r.data.perfil as PerfilInterno) : null;
}
