import Link from 'next/link';
import { SITUACAO_UI, SITUACOES, Situacao } from '@emdia/shared';
import { brl, Chip, Erro, Shell, Topo } from '@/components/ui';
import { ImportarPlanilha } from '@/components/ImportarPlanilha';
import { apiGet } from '@/lib/api';
import { perfilAtual } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

interface Lista {
  itens: {
    id: string;
    unidade: string;
    condomino: string;
    situacao: Situacao;
    taxas: number;
    valorAtualizado: string;
    ultimaAcao: string;
  }[];
  total: number;
}

/** TL02 · Cobranças (administradora e síndico). */
export default async function TL02({ searchParams }: { searchParams: Promise<{ situacao?: string }> }) {
  const { situacao = 'todas' } = await searchParams;
  const perfil = await perfilAtual();
  const r = await apiGet<Lista>(`/cobrancas?situacao=${situacao}&tamanho=100`);
  if (!r.ok || !perfil) return <Erro mensagem={r.ok ? 'Sessão inválida.' : r.mensagem} />;
  const filtros: [string, string][] = [
    ['todas', 'Todas'],
    ...SITUACOES.filter((s) => s !== 'ENCERRADA').map((s) => [s, SITUACAO_UI[s].rotulo] as [string, string]),
  ];
  return (
    <Shell perfil={perfil} ativo="/cobrancas">
      <Topo
        code="TL02 · Administradora e síndico"
        titulo="Cobranças"
        sub="Uma cobrança por unidade em atraso · clique em uma linha para ver o detalhe"
        direita={perfil === 'ADMINISTRADORA' ? <ImportarPlanilha /> : null}
      />
      <div className="filters">
        {filtros.map(([k, l]) => (
          <Link key={k} className={`fchip ${situacao === k ? 'on' : ''}`} href={`/cobrancas?situacao=${k}`}>
            {l}
          </Link>
        ))}
      </div>
      <div className="card" style={{ padding: '6px 10px' }}>
        <table className="t">
          <thead>
            <tr>
              <th>Unidade</th>
              <th>Condômino</th>
              <th>Situação</th>
              <th className="num">Taxas</th>
              <th className="num">Débito atualizado</th>
              <th>Última ação</th>
            </tr>
          </thead>
          <tbody>
            {r.data.itens.map((c) => (
              <tr key={c.id} className="click">
                <td>
                  <Link href={`/cobrancas/${c.id}`} style={{ fontWeight: 700 }}>
                    {c.unidade}
                  </Link>
                </td>
                <td>{c.condomino}</td>
                <td>
                  <Chip s={c.situacao} />
                </td>
                <td className="num">{c.taxas}</td>
                <td className="num">{brl(c.valorAtualizado)}</td>
                <td className="mut">{c.ultimaAcao}</td>
              </tr>
            ))}
            {r.data.itens.length === 0 && (
              <tr>
                <td colSpan={6} className="mut" style={{ textAlign: 'center', padding: 24 }}>
                  Nenhuma cobrança nesta situação.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="note" style={{ marginTop: 14 }}>
        <b>Régua de cobrança automática:</b> lembretes (D+5) e notificações formais (D+30) individuais, que
        nunca citam o débito de outra unidade.
      </div>
    </Shell>
  );
}
