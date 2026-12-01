'use client';

import { useEffect, useState } from 'react';
import { loginSchema } from '@emdia/shared';
import { Logo } from '@/components/Logo';

const PERFIS: Record<string, string> = {
  sindico: 'sindica@emdia.dev',
  adm: 'adm@emdia.dev',
  advogado: 'advogado@emdia.dev',
};
const DESTINO: Record<string, string> = {
  SINDICO: '/painel',
  ADMINISTRADORA: '/cobrancas',
  ADVOGADO: '/judicial',
};

export default function Login() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [acordado, setAcordado] = useState<boolean | null>(null);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get('perfil');
    if (p && PERFIS[p]) setEmail(PERFIS[p]);
    // Plano gratuito do Render: a API dorme após 15 min. Mostra aviso até ela responder.
    let vivo = true;
    const tentar = async (n: number) => {
      try {
        const r = await fetch('/health-api', { cache: 'no-store' });
        if (r.ok) return vivo && setAcordado(true);
      } catch {
        // API ainda acordando: tenta de novo abaixo
      }
      if (vivo) {
        setAcordado(false);
        if (n < 40) setTimeout(() => tentar(n + 1), 3000);
      }
    };
    tentar(0);
    return () => {
      vivo = false;
    };
  }, []);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const v = loginSchema.safeParse({ email, senha });
    if (!v.success) return setErro(v.error.issues[0].message);
    setEnviando(true);
    setErro('');
    const r = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(v.data),
    });
    const j = await r.json().catch(() => ({}));
    setEnviando(false);
    if (!r.ok) return setErro(j.mensagem ?? 'Não foi possível entrar.');
    window.location.href = DESTINO[j.perfil] ?? '/';
  }

  return (
    <div className="home" style={{ maxWidth: 420 }}>
      <div className="hero">
        <Logo />
        <div>
          <h1 style={{ margin: 0 }}>Em Dia</h1>
          <div className="mut">Cobrança condominial organizada</div>
        </div>
      </div>
      {acordado === false && (
        <div className="note" style={{ margin: '16px 0' }}>
          <b>Acordando o servidor…</b> No plano gratuito, o primeiro acesso depois de um tempo parado leva
          cerca de 1 minuto. Esta página tenta de novo sozinha.
        </div>
      )}
      <form className="card" style={{ marginTop: 18 }} onSubmit={entrar}>
        <label className="l">E-mail</label>
        <input
          className="input"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
        />
        <label className="l">Senha</label>
        <input
          className="input"
          type="password"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          autoComplete="current-password"
        />
        {erro && (
          <div className="warn" style={{ marginTop: 12 }}>
            {erro}
          </div>
        )}
        <button className="btn full" style={{ marginTop: 16 }} disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="mut" style={{ marginTop: 12 }}>
        Demonstração: senha Demo@2026
      </p>
    </div>
  );
}
