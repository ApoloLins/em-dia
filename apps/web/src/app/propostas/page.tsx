import Link from 'next/link';
import { Erro, Shell, Topo, data } from '@/components/ui';
import { apiGet } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface Item {
  id: string;
  unidade: string;
  condomino: string;
  situacao: string;
  percentualEntrada: number;
  numeroParcelas: number;
  criadaEm: string;
  prazoResposta: string;
  prazoVencido: boolean;
}

/** Propostas aguardando a decisão do síndico; prazo vencido em destaque (CA06.3). */
export default async function Propostas() {
  const r = await apiGet<Item[]>('/propostas?situacao=PENDENTE');
  if (!r.ok) return <Erro mensagem={r.mensagem} />;
  return (
    <Shell perfil="SINDICO" ativo="/propostas">
      <Topo
        code="TL06 · Síndico"
        titulo="Requer sua decisão"
        sub="Propostas de acordo · prazo de 5 dias úteis (RGN03)"
      />
      <div className="card">
        <div className="list">
          {r.data.length === 0 && <div className="mut">Nenhuma proposta aguardando decisão.</div>}
          {r.data.map((p) => (
            <div key={p.id} className={`item ${p.prazoVencido ? 'vencida' : ''}`}>
              <div>
                <b>
                  {p.unidade} · {p.condomino}
                </b>
                <div className="mut">
                  Entrada de {p.percentualEntrada}% + {p.numeroParcelas} parcelas · recebida em{' '}
                  {data(p.criadaEm)} ·{' '}
                  {p.prazoVencido ? (
                    <b style={{ color: 'var(--red)' }}>prazo vencido em {data(p.prazoResposta)}</b>
                  ) : (
                    `responder até ${data(p.prazoResposta)}`
                  )}
                </div>
              </div>
              <Link className="btn" href={`/propostas/${p.id}`}>
                Analisar
              </Link>
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
