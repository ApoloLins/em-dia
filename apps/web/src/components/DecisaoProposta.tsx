'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiPost } from '@/lib/api-cliente';

export function DecisaoProposta({
  id,
  unidade,
  decidida,
}: {
  id: string;
  unidade: string;
  decidida: boolean;
}) {
  const router = useRouter();
  const [modal, setModal] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [toast, setToast] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function aprovar() {
    setOcupado(true);
    const r = await apiPost(`/propostas/${id}/aprovar`);
    setOcupado(false);
    if (!r.ok) return setToast(r.mensagem);
    setToast('Acordo aprovado. O condômino será avisado por WhatsApp.');
    router.refresh();
  }

  async function recusar() {
    // CA06.2: a recusa sem motivo é impedida aqui e também na API.
    if (!motivo.trim()) return setErro('Escreva o motivo da recusa.');
    setOcupado(true);
    const r = await apiPost(`/propostas/${id}/recusar`, { motivo });
    setOcupado(false);
    if (!r.ok) return setErro(r.mensagem);
    setModal(false);
    setToast('Proposta recusada. O condômino foi avisado com o motivo.');
    router.refresh();
  }

  return (
    <>
      <div className="list">
        <button className="btn" disabled={decidida || ocupado} onClick={aprovar}>
          Aprovar acordo
        </button>
        <button
          className="btn danger"
          disabled={decidida || ocupado}
          onClick={() => {
            setErro('');
            setModal(true);
          }}
        >
          Recusar
        </button>
      </div>
      {modal && (
        <div className="modal" onClick={(e) => e.target === e.currentTarget && setModal(false)}>
          <div className="box">
            <h2>Recusar proposta · {unidade}</h2>
            <label className="l">Motivo (obrigatório)</label>
            <textarea className="input" rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            {erro && (
              <div className="warn" style={{ marginTop: 10 }} role="alert">
                {erro}
              </div>
            )}
            <div className="row between" style={{ marginTop: 14 }}>
              <button className="btn ghost" onClick={() => setModal(false)}>
                Cancelar
              </button>
              <button className="btn danger" disabled={ocupado} onClick={recusar}>
                Confirmar recusa
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && (
        <div className="toast" onClick={() => setToast('')}>
          {toast}
        </div>
      )}
    </>
  );
}
