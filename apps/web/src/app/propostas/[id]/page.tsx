import Link from 'next/link';
import { rotuloCompetencia } from '@emdia/shared';
import { brl, data, Erro, Shell, Topo } from '@/components/ui';
import { DecisaoProposta } from '@/components/DecisaoProposta';
import { apiGet } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface Proposta {
  id: string;
  cobrancaId: string;
  unidade: string;
  condomino: string;
  situacao: 'PENDENTE' | 'APROVADA' | 'RECUSADA';
  valorDebito: string;
  valorEntrada: string;
  dataEntrada: string;
  numeroParcelas: number;
  valorParcela: string;
  competencias: string[];
  criadaEm: string;
  prazoResposta: string;
  motivoRecusa: string | null;
  regras: { ok: boolean; texto: string }[];
  historico: { acordosAnteriores: number; cienciaEm: string | null };
}

/** TL06 · Análise da proposta (síndico). */
export default async function TL06({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await apiGet<Proposta>(`/propostas/${id}`);
  if (!r.ok) return <Erro mensagem={r.mensagem} />;
  const p = r.data;
  const comps = [...p.competencias].sort();
  return (
    <Shell perfil="SINDICO" ativo="/propostas">
      <Topo
        code="TL06 · Síndico"
        titulo={`Análise da proposta · ${p.unidade}`}
        sub={`${p.condomino} · recebida em ${data(p.criadaEm)} · responder até ${data(p.prazoResposta)}`}
      />
      {p.situacao === 'APROVADA' && (
        <div className="ok" style={{ marginBottom: 16 }}>
          <b>Acordo aprovado.</b> A cobrança {p.unidade} passou para Acordo ativo e {p.numeroParcelas}{' '}
          parcelas foram geradas. <Link href={`/cobrancas/${p.cobrancaId}`}>Ver cobrança</Link>
        </div>
      )}
      {p.situacao === 'RECUSADA' && (
        <div className="warn" style={{ marginBottom: 16 }}>
          <b>Proposta recusada.</b> Motivo: {p.motivoRecusa}
        </div>
      )}
      <div className="grid g2">
        <div className="card">
          <h2>Proposta</h2>
          <div className="kv">
            <span>Débito atualizado</span>
            <b style={{ color: 'var(--ink)' }}>{brl(p.valorDebito)}</b>
          </div>
          <div className="kv">
            <span>Entrada em {data(p.dataEntrada)}</span>
            <b style={{ color: 'var(--ink)' }}>{brl(p.valorEntrada)}</b>
          </div>
          <div className="kv">
            <span>Parcelas</span>
            <b style={{ color: 'var(--ink)' }}>
              {p.numeroParcelas} × {brl(p.valorParcela)}
            </b>
          </div>
          <div className="kv">
            <span>Taxas incluídas</span>
            <span>
              {rotuloCompetencia(comps[0])} a {rotuloCompetencia(comps[comps.length - 1])}
            </span>
          </div>
          <h2 style={{ marginTop: 18 }}>Conferência com as regras (RGN03)</h2>
          {p.regras.map((x) => (
            <div key={x.texto} className={`rule ${x.ok ? 'pass' : 'fail'}`}>
              <span className="ic">{x.ok ? '✓' : '!'}</span>
              {x.texto}
            </div>
          ))}
        </div>
        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card">
            <h2>Histórico do condômino</h2>
            <div className="kv">
              <span>Acordos anteriores</span>
              <span>{p.historico.acordosAnteriores || 'Nenhum'}</span>
            </div>
            <div className="kv">
              <span>Notificação formal</span>
              <span>
                {p.historico.cienciaEm ? `Ciência em ${data(p.historico.cienciaEm)}` : 'Sem ciência'}
              </span>
            </div>
          </div>
          <div className="card">
            <h2>Decisão</h2>
            <DecisaoProposta id={p.id} unidade={p.unidade} decidida={p.situacao !== 'PENDENTE'} />
            <div className="mut" style={{ marginTop: 10 }}>
              Ao recusar, informe o motivo: o condômino recebe a resposta e pode enviar nova proposta.
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
