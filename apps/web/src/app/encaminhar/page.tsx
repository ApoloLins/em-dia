import { Situacao } from '@emdia/shared';
import { Erro, Shell, Topo } from '@/components/ui';
import { Encaminhar } from '@/components/Encaminhar';
import { apiGet } from '@/lib/api';

export const dynamic = 'force-dynamic';

export interface Candidata {
  id: string;
  unidade: string;
  condomino: string;
  situacao: Situacao;
  taxas: number;
  diasMaisAntiga: number;
  valorAtualizado: string;
  cienciaRegistrada: boolean;
  apta: boolean;
  documentos: { nome: string; ok: boolean }[];
}

/** TL07 · Encaminhar ao advogado (síndico). */
export default async function TL07({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const r = await apiGet<{
    cobrancas: Candidata[];
    advogados: { id: string; nome: string; oab: string | null }[];
  }>('/encaminhamentos');
  if (!r.ok) return <Erro mensagem={r.mensagem} />;
  const lista = r.data.cobrancas;
  const inicial = lista.find((c) => c.id === id) ?? lista.find((c) => c.unidade === 'A-101') ?? lista[0];
  return (
    <Shell perfil="SINDICO" ativo="/encaminhar">
      <Topo
        code="TL07 · Síndico"
        titulo="Encaminhar ao advogado"
        sub="Gera o dossiê e entrega o caso ao escritório responsável"
      />
      {lista.length === 0 ? (
        <div className="note">Nenhuma cobrança em aberto, notificada ou descumprida.</div>
      ) : (
        <Encaminhar cobrancas={lista} advogados={r.data.advogados} inicial={inicial.id} />
      )}
    </Shell>
  );
}
