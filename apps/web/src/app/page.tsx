import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Logo } from '@/components/Logo';
import { DEMO_MODE } from '@/lib/config';

export const dynamic = 'force-dynamic';

/** Página inicial de demonstração (como no protótipo). Só aparece com DEMO_MODE=true. */
export default function Inicio() {
  if (!DEMO_MODE) redirect('/login');
  return (
    <div className="home">
      <div className="hero">
        <Logo />
        <div>
          <h1 style={{ margin: 0 }}>Em Dia</h1>
          <div className="mut">Cobrança condominial organizada, do vencimento à quitação</div>
        </div>
      </div>
      <p className="sub">
        Demonstração da N2 de Análise e Projeto de Sistemas · Apolo Lins Mendes · Os dados são fictícios.
      </p>
      <div className="roles">
        <Link className="role" href="/login?perfil=sindico">
          <span className="tag">Síndico</span>
          <b>Marta</b>
          <span className="mut">Painel, decisão sobre acordos e encaminhamento ao advogado</span>
        </Link>
        <Link className="role" href="/login?perfil=adm">
          <span className="tag">Administradora</span>
          <b>Gestão Predial</b>
          <span className="mut">Cobranças, régua de avisos e registro de pagamentos</span>
        </Link>
        <Link className="role" href="/caixa-de-saida">
          <span className="tag">Condômino</span>
          <b>Rafael · C-203</b>
          <span className="mut">Consulta do débito e proposta de parcelamento</span>
        </Link>
        <Link className="role" href="/login?perfil=advogado">
          <span className="tag">Advogado</span>
          <b>Dr. André</b>
          <span className="mut">Dossiês recebidos e andamento judicial</span>
        </Link>
      </div>
      <div className="flow">
        <b>Roteiro sugerido (fluxo principal do MVP)</b>
        <ol>
          <li>
            Condômino: abra o link da C-203 na <Link href="/caixa-de-saida">Caixa de saída</Link> e toque em{' '}
            <i>Propor parcelamento</i> (Meu débito, TL04).
          </li>
          <li>
            Em Propor acordo (TL05), teste uma entrada abaixo de 20% para ver a mensagem de erro; depois envie
            com 20% e 6 parcelas.
          </li>
          <li>
            Síndico: em Análise da proposta (TL06), tente recusar sem motivo, confira as regras e aprove.
          </li>
          <li>
            Veja a cobrança C-203 em Detalhe da cobrança (TL03) com a situação <i>Acordo ativo</i> e as
            parcelas geradas.
          </li>
          <li>Opcional: Encaminhar ao advogado (TL07) e Carteira judicial (TL08).</li>
        </ol>
        <p className="mut" style={{ marginTop: 12 }}>
          Acessos: sindica@emdia.dev, adm@emdia.dev e advogado@emdia.dev · senha Demo@2026
        </p>
      </div>
    </div>
  );
}
