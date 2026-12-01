'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatarData, lerDataBR, Situacao, TIPO_ANDAMENTO_ROTULO, TipoAndamento } from '@emdia/shared';
import { Chip } from './Chip';
import { apiPost } from '@/lib/api-cliente';

export interface Caso {
  id: string;
  unidade: string;
  devedor: string;
  situacao: Situacao;
  encaminhadaEm: string | null;
  recebidaEm: string | null;
  dossie: { id: string; protocolo: string } | null;
  andamentos: { data: string; tipo: TipoAndamento; descricao: string }[];
}

const TIPOS: TipoAndamento[] = ['AJUIZAMENTO', 'CITACAO', 'ACORDO_JUDICIAL', 'QUITACAO', 'EXTINCAO'];

export function Carteira({ casos }: { casos: Caso[] }) {
  const router = useRouter();
  const [sel, setSel] = useState(casos[0].id);
  const [tipo, setTipo] = useState<TipoAndamento>('AJUIZAMENTO');
  const [dataTxt, setDataTxt] = useState('01/12/2026');
  const [obs, setObs] = useState('');
  const [erro, setErro] = useState('');
  const [toast, setToast] = useState('');
  const c = casos.find((x) => x.id === sel) ?? casos[0];

  async function registrar() {
    setErro('');
    if (!obs.trim()) return setErro('Descreva o andamento ou informe o número do processo.');
    const d = lerDataBR(dataTxt);
    if (!d) return setErro('Informe a data no formato dd/mm/aaaa.');
    const r = await apiPost(`/judicial/casos/${c.id}/andamentos`, { tipo, data: d, descricao: obs });
    if (!r.ok) return setErro(r.mensagem);
    setObs('');
    setToast(
      tipo === 'QUITACAO'
        ? 'Quitação registrada. A cobrança foi marcada como Quitada.'
        : 'Andamento registrado e visível para o síndico.',
    );
    router.refresh();
  }

  async function confirmar() {
    const r = await apiPost(`/judicial/casos/${c.id}/recebimento`);
    setToast(r.ok ? 'Recebimento do dossiê confirmado.' : r.mensagem);
    router.refresh();
  }

  return (
    <div className="grid g2">
      <div className="card">
        <h2>Casos recebidos</h2>
        <table className="t">
          <thead>
            <tr>
              <th>Unidade</th>
              <th>Devedor</th>
              <th>Dossiê</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {casos.map((k) => (
              <tr
                key={k.id}
                className="click"
                onClick={() => setSel(k.id)}
                style={k.id === sel ? { background: '#FAF9F6' } : undefined}
              >
                <td>
                  <b>{k.unidade}</b>
                </td>
                <td>{k.devedor}</td>
                <td className="mut">
                  {k.recebidaEm
                    ? `Recebido em ${formatarData(k.recebidaEm.slice(0, 10)).slice(0, 5)}`
                    : 'Aguardando confirmação'}
                </td>
                <td>
                  <Chip s={k.situacao} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 14 }}>
          {c.dossie && (
            <a className="btn sec" href={`/api/dossies/${c.dossie.id}/arquivo`}>
              Baixar dossiê {c.unidade}
            </a>
          )}
          {!c.recebidaEm && (
            <button className="btn" onClick={confirmar}>
              Confirmar recebimento
            </button>
          )}
        </div>
        {c.dossie && (
          <div className="mut" style={{ marginTop: 8 }}>
            Protocolo {c.dossie.protocolo}
          </div>
        )}
      </div>
      <div className="grid" style={{ alignContent: 'start' }}>
        <div className="card">
          <h2>Registrar andamento · {c.unidade}</h2>
          <label className="l">Tipo</label>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAndamento)}>
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {TIPO_ANDAMENTO_ROTULO[t]}
              </option>
            ))}
          </select>
          <label className="l">Data</label>
          <input className="input" value={dataTxt} onChange={(e) => setDataTxt(e.target.value)} />
          <label className="l">Número do processo e observação</label>
          <input
            className="input"
            value={obs}
            onChange={(e) => setObs(e.target.value)}
            placeholder="Ex.: 0000000-00.2026.8.17.2810 · distribuída à 2ª Vara Cível"
          />
          {erro && (
            <div className="warn" style={{ marginTop: 10 }} role="alert">
              {erro}
            </div>
          )}
          <button
            className="btn"
            style={{ marginTop: 14 }}
            disabled={c.situacao !== 'JUDICIALIZADA'}
            onClick={registrar}
          >
            Registrar
          </button>
        </div>
        <div className="card">
          <h2>Histórico judicial</h2>
          <ul className="timeline">
            {c.andamentos.length === 0 && (
              <li>
                <b>Sem andamentos</b>
                <span className="mut">Registre o ajuizamento quando distribuir a ação.</span>
              </li>
            )}
            {c.andamentos.map((a, i) => (
              <li key={i}>
                <b>{TIPO_ANDAMENTO_ROTULO[a.tipo]}</b>
                <span className="mut">
                  {formatarData(a.data)} · {a.descricao}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {toast && (
        <div className="toast" onClick={() => setToast('')}>
          {toast}
        </div>
      )}
    </div>
  );
}
