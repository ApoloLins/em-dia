'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { brl, SITUACAO_UI } from '@emdia/shared';
import { apiPost } from '@/lib/api-cliente';
import type { Candidata } from '@/app/encaminhar/page';

export function Encaminhar({
  cobrancas,
  advogados,
  inicial,
}: {
  cobrancas: Candidata[];
  advogados: { id: string; nome: string; oab: string | null }[];
  inicial: string;
}) {
  const router = useRouter();
  const [id, setId] = useState(inicial);
  const [adv, setAdv] = useState(advogados[0]?.id ?? '');
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const c = cobrancas.find((x) => x.id === id)!;

  async function encaminhar() {
    setOcupado(true);
    const r = await apiPost<{ protocolo: string }>(`/cobrancas/${id}/encaminhar`, { advogadoId: adv });
    setOcupado(false);
    setResultado(
      r.ok
        ? {
            ok: true,
            texto: `Dossiê enviado ao advogado. A cobrança ${c.unidade} passou para Judicializada. Protocolo ${r.data.protocolo}.`,
          }
        : { ok: false, texto: r.mensagem },
    );
    if (r.ok) router.refresh();
  }

  return (
    <div className="grid g2">
      <div className="card">
        <h2>Cobrança</h2>
        <select
          value={id}
          onChange={(e) => {
            setId(e.target.value);
            setResultado(null);
          }}
        >
          {cobrancas.map((x) => (
            <option key={x.id} value={x.id}>
              {x.unidade} · {x.condomino} · {SITUACAO_UI[x.situacao].rotulo}
            </option>
          ))}
        </select>
        <div style={{ marginTop: 14 }}>
          <div className="kv">
            <span>Taxas em atraso</span>
            <span>{c.taxas}</span>
          </div>
          <div className="kv">
            <span>Atraso da taxa mais antiga</span>
            <span>{c.diasMaisAntiga} dias</span>
          </div>
          <div className="kv">
            <span>Débito atualizado</span>
            <b style={{ color: 'var(--ink)' }}>{brl(c.valorAtualizado)}</b>
          </div>
        </div>
        <label className="l">Advogado responsável</label>
        <select value={adv} onChange={(e) => setAdv(e.target.value)}>
          {advogados.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}
              {a.oab ? ` · ${a.oab}` : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="card">
        <h2>Conteúdo do dossiê</h2>
        {c.documentos.map((d) => (
          <div key={d.nome} className={`rule ${d.ok ? 'pass' : 'fail'}`}>
            <span className="ic">{d.ok ? '✓' : '!'}</span>
            {d.nome}
          </div>
        ))}
        <div style={{ marginTop: 14 }}>
          {resultado ? (
            <div className={resultado.ok ? 'ok' : 'warn'} role="alert">
              {resultado.ok ? <b>Dossiê gerado. </b> : null}
              {resultado.texto}
            </div>
          ) : (
            <button className="btn full" disabled={ocupado} onClick={encaminhar}>
              {ocupado ? 'Gerando dossiê…' : 'Gerar dossiê e encaminhar'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
