import Link from 'next/link';
import { dataHora, Erro, Shell, Topo } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { perfilAtual } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

interface Msg {
  id: string;
  canal: string;
  destinatario: string;
  assunto: string;
  corpo: string;
  link: string | null;
  status: string;
  criadoEm: string;
}

/** Caixa de saída (demonstração): mensagens enviadas pelo OutboxAdapter e links de notificação. */
export default async function CaixaDeSaida() {
  const perfil = await perfilAtual();
  const r = await apiGet<Msg[]>('/caixa-de-saida');
  if (!r.ok || !perfil) return <Erro mensagem={r.ok ? 'Sessão inválida.' : r.mensagem} />;
  return (
    <Shell perfil={perfil} ativo="/caixa-de-saida">
      <Topo
        code="Demonstração"
        titulo="Caixa de saída"
        sub="Mensagens individuais enviadas pelo sistema (e-mail e WhatsApp simulados)"
      />
      <div className="card">
        <div className="list">
          {r.data.length === 0 && <div className="mut">Nenhuma mensagem enviada ainda.</div>}
          {r.data.map((m) => (
            <div key={m.id} className="item" style={{ alignItems: 'flex-start' }}>
              <div>
                <b>{m.assunto}</b>
                <div className="mut">
                  {dataHora(m.criadoEm)} · {m.canal} · para {m.destinatario} · {m.status}
                </div>
                <div style={{ marginTop: 6 }}>{m.corpo}</div>
              </div>
              {m.link && (
                <Link className="btn sec" href={m.link}>
                  Abrir link
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
