'use client';

import { useEffect, useState } from 'react';
import { apiPost } from '@/lib/api-cliente';

/** Entrada do condômino pelo link da notificação (CA04.1); link vencido pede código (CA04.2). */
export default function Acesso() {
  const [estado, setEstado] = useState<'entrando' | 'expirado' | 'codigo' | 'erro'>('entrando');
  const [msg, setMsg] = useState('');
  const [codigo, setCodigo] = useState('');
  const [token, setToken] = useState('');

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('t') ?? '';
    setToken(t);
    apiPost('/auth/condomino/link', { token: t }).then((r) => {
      if (r.ok) window.location.href = '/meu-debito';
      else if (r.codigo === 'LINK_EXPIRADO') {
        setEstado('expirado');
        setMsg(r.mensagem);
      } else {
        setEstado('erro');
        setMsg(r.mensagem);
      }
    });
  }, []);

  async function pedirCodigo() {
    const r = await apiPost<{ destino: string }>('/auth/condomino/codigo', { token });
    if (!r.ok) return setMsg(r.mensagem);
    setEstado('codigo');
    setMsg(`Enviamos um código de 6 dígitos para ${r.data.destino}.`);
  }
  async function verificar(e: React.FormEvent) {
    e.preventDefault();
    const r = await apiPost('/auth/condomino/verificar', { token, codigo });
    if (r.ok) window.location.href = '/meu-debito';
    else setMsg(r.mensagem);
  }

  return (
    <div className="mobile">
      <div className="hd">
        <div className="brand">Em Dia</div>
        <div style={{ fontSize: 13, opacity: 0.85 }}>Residencial Jardim das Mangueiras</div>
      </div>
      <div className="bd">
        {estado === 'entrando' && <p className="mut">Abrindo sua página…</p>}
        {estado === 'erro' && <div className="warn">{msg}</div>}
        {estado === 'expirado' && (
          <>
            <div className="note">{msg}</div>
            <button className="btn full" style={{ marginTop: 14 }} onClick={pedirCodigo}>
              Receber código de verificação
            </button>
          </>
        )}
        {estado === 'codigo' && (
          <form onSubmit={verificar}>
            <div className="note">{msg}</div>
            <label className="l">Código</label>
            <input
              className="input"
              inputMode="numeric"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
            />
            <button className="btn full" style={{ marginTop: 12 }}>
              Confirmar
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
