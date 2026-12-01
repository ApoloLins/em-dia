'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { lerDataBR, lerValorBR } from '@emdia/shared';
import { apiPost } from '@/lib/api-cliente';

/** US07 · registro de pagamento (CA07.1 e CA07.2). */
export function RegistrarPagamento({
  cobrancaId,
  unidade,
  saldo,
}: {
  cobrancaId: string;
  unidade: string;
  saldo: string;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [valor, setValor] = useState(saldo.replace('.', ','));
  const [dataTxt, setDataTxt] = useState('01/12/2026');
  const [forma, setForma] = useState('BOLETO');
  const [erro, setErro] = useState('');
  const [toast, setToast] = useState('');

  async function confirmar() {
    const v = lerValorBR(valor);
    const d = lerDataBR(dataTxt);
    if (!v || v.lte(0)) return setErro('Informe um valor maior que zero.');
    if (!d) return setErro('Informe a data no formato dd/mm/aaaa.');
    const r = await apiPost<{ mensagem: string }>(`/cobrancas/${cobrancaId}/pagamentos`, {
      valor: v.toNumber(),
      data: d,
      forma,
    });
    if (!r.ok) return setErro(r.mensagem);
    setAberto(false);
    setToast(r.data.mensagem);
    router.refresh();
  }

  return (
    <>
      <button
        className="btn"
        onClick={() => {
          setErro('');
          setAberto(true);
        }}
      >
        Registrar pagamento
      </button>
      {aberto && (
        <div className="modal" onClick={(e) => e.target === e.currentTarget && setAberto(false)}>
          <div className="box">
            <h2>Registrar pagamento · {unidade}</h2>
            <label className="l">Valor recebido</label>
            <input className="input" value={valor} onChange={(e) => setValor(e.target.value)} />
            <label className="l">Data do crédito</label>
            <input className="input" value={dataTxt} onChange={(e) => setDataTxt(e.target.value)} />
            <label className="l">Forma</label>
            <select value={forma} onChange={(e) => setForma(e.target.value)}>
              <option value="BOLETO">Boleto da administradora</option>
              <option value="PIX">Pix na conta do condomínio</option>
              <option value="DEPOSITO">Depósito</option>
            </select>
            {erro && (
              <div className="warn" style={{ marginTop: 12 }} role="alert">
                {erro}
              </div>
            )}
            <div className="row between" style={{ marginTop: 16 }}>
              <button className="btn ghost" onClick={() => setAberto(false)}>
                Cancelar
              </button>
              <button className="btn" onClick={confirmar}>
                Confirmar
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
