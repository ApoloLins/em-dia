'use client';

import { useEffect, useState } from 'react';

/** Demonstração: gera um link assinado da C-203 (como o enviado na notificação) e abre. */
export default function DemoCondomino() {
  const [erro, setErro] = useState('');
  useEffect(() => {
    fetch('/api/demo/link-condomino?unidade=C-203')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((j: { link: string }) => {
        const t = new URL(j.link).searchParams.get('t');
        window.location.href = `/acesso?t=${encodeURIComponent(t ?? '')}`;
      })
      .catch(() => setErro('O servidor está acordando. Recarregue a página em alguns segundos.'));
  }, []);
  return (
    <div className="home" style={{ maxWidth: 420 }}>
      {erro ? (
        <div className="warn">{erro}</div>
      ) : (
        <p className="mut">Abrindo o link da notificação da unidade C-203…</p>
      )}
    </div>
  );
}
