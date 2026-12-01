'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { brl, simularAcordo, somarDias } from '@emdia/shared';
import { apiPost } from '@/lib/api-cliente';
import { MeuDebito } from '@/lib/tipos';

/** TL05 · Propor acordo, com simulação em tempo real e as regras da RGN03 (mesmo motor da API). */
export default function TL05() {
  const [d, setD] = useState<MeuDebito | null>(null);
  const [erroCarga, setErroCarga] = useState('');
  const [pct, setPct] = useState(20);
  const [np, setNp] = useState(6);
  const [entrada, setEntrada] = useState('');
  const [tentou, setTentou] = useState(false);
  const [erroEnvio, setErroEnvio] = useState('');
  const [enviada, setEnviada] = useState<{
    valorEntrada: string;
    valorParcela: string;
    numeroParcelas: number;
    prazoResposta: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/me/debito', { cache: 'no-store' })
      .then(async (r) =>
        r.ok
          ? r.json()
          : Promise.reject(
              (await r.json().catch(() => ({}))).mensagem ?? 'Faça o acesso pelo link da notificação.',
            ),
      )
      .then((j: MeuDebito) => {
        setD(j);
        setEntrada(somarDias(j.hoje, 9));
      })
      .catch((m) => setErroCarga(String(m)));
  }, []);

  const sim = useMemo(
    () =>
      d && !d.emDia
        ? simularAcordo(
            {
              debito: d.memoria.saldo,
              percentualEntrada: pct / 100,
              numeroParcelas: np,
              dataEntrada: entrada || d.hoje,
            },
            d.parametros,
            d.hoje,
          )
        : null,
    [d, pct, np, entrada],
  );

  if (erroCarga) return <div className="warn">{erroCarga}</div>;
  if (!d || !sim) return <div className="skeleton" style={{ height: 220 }} />;

  if (enviada)
    return (
      <>
        <div className="ok">
          <b>Proposta enviada.</b>
          <br />
          Entrada de {brl(enviada.valorEntrada)} + {enviada.numeroParcelas} parcelas de{' '}
          {brl(enviada.valorParcela)}. A síndica responde em até 5 dias úteis e você será avisado por
          WhatsApp.
        </div>
        <Link className="btn sec full" style={{ marginTop: 14 }} href="/meu-debito">
          Voltar ao meu débito
        </Link>
      </>
    );

  async function enviar() {
    setTentou(true);
    setErroEnvio('');
    if (!sim!.valida) return;
    const r = await apiPost<typeof enviada & object>('/me/propostas', {
      percentualEntrada: pct,
      numeroParcelas: np,
      dataEntrada: entrada,
    });
    if (r.ok) setEnviada(r.data);
    else setErroEnvio(r.mensagem);
  }

  return (
    <>
      <div className="row between" style={{ marginBottom: 8 }}>
        <div className="crumb">TL05 · Propor acordo</div>
        <Link className="btn ghost" href="/meu-debito">
          Voltar
        </Link>
      </div>
      <div className="mut">Débito atualizado</div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{brl(d.memoria.saldo)}</div>
      <label className="l">
        Entrada ({pct}% · {brl(sim.valorEntrada)})
      </label>
      <input
        type="range"
        min={5}
        max={60}
        value={pct}
        onChange={(e) => setPct(Number(e.target.value))}
        aria-label="Percentual de entrada"
      />
      <label className="l">Número de parcelas</label>
      <select value={np} onChange={(e) => setNp(Number(e.target.value))}>
        {Array.from({ length: 15 }, (_, i) => i + 2).map((i) => (
          <option key={i} value={i}>
            {i}
          </option>
        ))}
      </select>
      <label className="l">Vencimento da entrada</label>
      <input
        className="input"
        type="date"
        value={entrada}
        min={d.hoje}
        onChange={(e) => setEntrada(e.target.value)}
      />
      <div className="card" style={{ marginTop: 14, padding: 14 }}>
        <div className="kv">
          <span>Parcelas de</span>
          <b style={{ color: 'var(--ink)', fontSize: 18 }}>{brl(sim.valorParcela)}</b>
        </div>
        <div className="kv">
          <span>Total do acordo</span>
          <span>{brl(sim.debito)}</span>
        </div>
      </div>
      {(tentou || sim.violacoes.length > 0) && sim.violacoes.length > 0 && (
        <div className="warn" style={{ marginTop: 12 }} role="alert">
          {sim.violacoes.map((v) => (
            <div key={v.regra}>{v.mensagem}</div>
          ))}
        </div>
      )}
      {erroEnvio && (
        <div className="warn" style={{ marginTop: 12 }} role="alert">
          {erroEnvio}
        </div>
      )}
      {tentou && !sim.valida && (
        <div className="mut" style={{ marginTop: 6 }}>
          Ajuste a proposta: ela está fora das regras do condomínio.
        </div>
      )}
      <button className="btn full" style={{ marginTop: 12 }} onClick={enviar}>
        Enviar proposta
      </button>
      <div className="mut" style={{ marginTop: 10 }}>
        Regras aprovadas em assembleia: entrada mínima de 20%, até 12 parcelas e parcela mínima de R$ 150,00.
      </div>
    </>
  );
}
