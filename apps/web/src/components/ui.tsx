import Link from 'next/link';
import { brl as brlShared, formatarData, Situacao, SITUACAO_UI } from '@emdia/shared';
import { Logo } from './Logo';
import { SairBotao } from './SairBotao';

export const brl = (v: string | number) => brlShared(v);
export const data = (iso: string) => formatarData(iso.slice(0, 10));
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Recife',
    dateStyle: 'short',
    timeStyle: 'short',
  });

export function Chip({ s }: { s: Situacao }) {
  const u = SITUACAO_UI[s];
  return <span className={`chip ${u.classe}`}>{u.rotulo}</span>;
}

type Perfil = 'SINDICO' | 'ADMINISTRADORA' | 'ADVOGADO';
const MENU: Record<Perfil, { nome: string; pessoa: string; links: [string, string, string][] }> = {
  SINDICO: {
    nome: 'Síndico',
    pessoa: 'Marta Albuquerque',
    links: [
      ['/painel', 'Painel de inadimplência', 'TL01'],
      ['/cobrancas', 'Cobranças', 'TL02'],
      ['/propostas', 'Propostas de acordo', 'TL06'],
      ['/encaminhar', 'Encaminhar ao advogado', 'TL07'],
      ['/caixa-de-saida', 'Caixa de saída', 'Demo'],
    ],
  },
  ADMINISTRADORA: {
    nome: 'Administradora',
    pessoa: 'Gestão Predial (operador)',
    links: [
      ['/cobrancas', 'Cobranças', 'TL02'],
      ['/caixa-de-saida', 'Caixa de saída', 'Demo'],
    ],
  },
  ADVOGADO: {
    nome: 'Advogado',
    pessoa: 'Dr. André Câmara',
    links: [['/judicial', 'Carteira judicial', 'TL08']],
  },
};

export function Shell({
  perfil,
  ativo,
  children,
}: {
  perfil: Perfil;
  ativo: string;
  children: React.ReactNode;
}) {
  const m = MENU[perfil];
  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <Logo />
          Em Dia
        </div>
        <div className="who">{m.nome}</div>
        {m.links.map(([href, rot, code]) => (
          <Link key={href} className={`nav ${href === ativo ? 'on' : ''}`} href={href}>
            <small>{code}</small>
            {rot}
          </Link>
        ))}
        <div className="foot">
          Residencial Jardim das Mangueiras
          <br />
          {m.pessoa}
          <br />
          <br />
          <SairBotao />
        </div>
      </aside>
      <main>{children}</main>
    </div>
  );
}

export function Topo({
  code,
  titulo,
  sub,
  direita,
}: {
  code: string;
  titulo: string;
  sub?: string;
  direita?: React.ReactNode;
}) {
  return (
    <div className="top">
      <div>
        <div className="crumb">{code}</div>
        <h1>{titulo}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
      <div className="row">{direita}</div>
    </div>
  );
}

export function Erro({ mensagem }: { mensagem: string }) {
  return (
    <div className="home">
      <div className="warn">
        <b>Não foi possível carregar.</b> {mensagem}
      </div>
      <p className="mut">
        <a href="">Tentar de novo</a> · <Link href="/login">Entrar</Link>
      </p>
    </div>
  );
}
