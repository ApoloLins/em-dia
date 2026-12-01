'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface Resumo {
  linhasLidas: number;
  taxasRegistradas: number;
  cobrancasAbertas: number;
  cobrancasAtualizadas: number;
  recusadas: { linha: number; unidade: string; motivo: string }[];
}

/** US01 · importação de planilha (.xlsx ou .csv). */
export function ImportarPlanilha() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState('');
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function importar() {
    if (!arquivo) return setErro('Escolha a planilha (.xlsx ou .csv).');
    setOcupado(true);
    const fd = new FormData();
    fd.append('arquivo', arquivo);
    const r = await fetch('/api/importacoes', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    setOcupado(false);
    if (!r.ok) return setErro(j.mensagem ?? 'Não foi possível importar.');
    setResumo(j);
    router.refresh();
  }

  return (
    <>
      <button
        className="btn sec"
        onClick={() => {
          setAberto(true);
          setResumo(null);
          setErro('');
        }}
      >
        Importar taxas (planilha)
      </button>
      {aberto && (
        <div className="modal" onClick={(e) => e.target === e.currentTarget && setAberto(false)}>
          <div className="box">
            <h2>Importar taxas vencidas</h2>
            {resumo ? (
              <>
                <div className="ok">
                  <b>Importação concluída.</b> {resumo.linhasLidas} linhas lidas, {resumo.taxasRegistradas}{' '}
                  taxas registradas, {resumo.cobrancasAbertas} novas cobranças abertas e{' '}
                  {resumo.recusadas.length} linha(s) recusada(s).
                </div>
                {resumo.recusadas.length > 0 && (
                  <ul className="mut">
                    {resumo.recusadas.map((x) => (
                      <li key={x.linha}>
                        Linha {x.linha} ({x.unidade}): {x.motivo}
                      </li>
                    ))}
                  </ul>
                )}
                <button className="btn full" style={{ marginTop: 12 }} onClick={() => setAberto(false)}>
                  Fechar
                </button>
              </>
            ) : (
              <>
                <p className="mut">
                  Envie a planilha exportada pela administradora (.xlsx ou .csv) com unidade, competência,
                  vencimento e valor.
                </p>
                <label className="drop">
                  {arquivo ? <b>{arquivo.name}</b> : 'Clique para escolher o arquivo'}
                  <input
                    type="file"
                    accept=".xlsx,.csv"
                    hidden
                    onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
                  />
                </label>
                {erro && (
                  <div className="warn" role="alert">
                    {erro}
                  </div>
                )}
                <div className="row between" style={{ marginTop: 12 }}>
                  <button className="btn ghost" onClick={() => setAberto(false)}>
                    Cancelar
                  </button>
                  <button className="btn" disabled={ocupado} onClick={importar}>
                    {ocupado ? 'Importando…' : 'Importar'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
