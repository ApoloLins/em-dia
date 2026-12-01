import Link from 'next/link';
import { Situacao, SITUACAO_COR_BARRA, SITUACAO_UI } from '@emdia/shared';
import { brl, data, Erro, Shell, Topo } from '@/components/ui';
import { apiGet } from '@/lib/api';

export const dynamic = 'force-dynamic';

interface Indicadores {
  dataCalculo: string;
  unidades: number;
  inadimplentes: number;
  percentualInadimplencia: number;
  totalAReceber: string;
  faixas: { ate60: number; ate90: number; mais90: number };
  distribuicao: Record<string, number>;
  propostas: {
    id: string;
    unidade: string;
    condomino: string;
    percentualEntrada: number;
    numeroParcelas: number;
    criadaEm: string;
    prazoResposta: string;
    prazoVencido: boolean;
  }[];
  aptas: { id: string; unidade: string; condomino: string; descricao: string }[];
}

const ORDEM: Situacao[] = [
  'EM_ABERTO',
  'NOTIFICADA',
  'EM_NEGOCIACAO',
  'ACORDO_ATIVO',
  'ACORDO_DESCUMPRIDO',
  'JUDICIALIZADA',
];

/** TL01 · Painel de inadimplência (síndico). RGN06: nomes só aqui, nunca para outros condôminos. */
export default async function TL01() {
  const r = await apiGet<Indicadores>('/indicadores');
  if (!r.ok) return <Erro mensagem={r.mensagem} />;
  const i = r.data;
  const mx = Math.max(1, ...ORDEM.map((s) => i.distribuicao[s] ?? 0));
  const meta = Math.min(100, (i.percentualInadimplencia / 25) * 100);
  return (
    <Shell perfil="SINDICO" ativo="/painel">
      <Topo
        code="TL01 · Síndico"
        titulo="Painel de inadimplência"
        sub={`Atualizado em ${data(i.dataCalculo)}, com encargos calculados pela convenção`}
        direita={
          <Link className="btn sec" href="/cobrancas">
            Ver cobranças
          </Link>
        }
      />
      <div className="grid g4">
        <div className="card kpi">
          <div className="lab">Unidades inadimplentes</div>
          <div className="val">{i.percentualInadimplencia.toLocaleString('pt-BR')}%</div>
          <div className="meta">
            {i.inadimplentes} de {i.unidades} · meta 8% (RN01)
          </div>
          <div className="bar">
            <i style={{ width: `${meta}%` }} />
          </div>
        </div>
        <div className="card kpi">
          <div className="lab">Total a receber</div>
          <div className="val">{brl(i.totalAReceber)}</div>
          <div className="meta">{i.faixas.mais90} unidades com mais de 90 dias</div>
        </div>
        <div className="card kpi">
          <div className="lab">Acordos em andamento</div>
          <div className="val">{i.distribuicao.ACORDO_ATIVO ?? 0}</div>
          <div className="meta">meta de recuperação: 35% (RN02)</div>
        </div>
        <div className="card kpi">
          <div className="lab">Aguardando sua decisão</div>
          <div className="val">{i.propostas.length}</div>
          <div className="meta">propostas de acordo · prazo de 5 dias úteis</div>
        </div>
      </div>
      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Cobranças por situação</h2>
          {ORDEM.map((s) => (
            <div className="hbar" key={s}>
              <span>{SITUACAO_UI[s].rotulo}</span>
              <span className="tr">
                <i
                  style={{
                    width: `${((i.distribuicao[s] ?? 0) / mx) * 100}%`,
                    background: SITUACAO_COR_BARRA[s],
                  }}
                />
              </span>
              <b>{i.distribuicao[s] ?? 0}</b>
            </div>
          ))}
          <div className="mut" style={{ marginTop: 10 }}>
            Idade da dívida: até 60 dias, {i.faixas.ate60} unidades · 61 a 90 dias, {i.faixas.ate90} · mais de
            90 dias, {i.faixas.mais90}
          </div>
        </div>
        <div className="grid">
          <div className="card">
            <h2>Requer sua decisão</h2>
            <div className="list">
              {i.propostas.length === 0 && <div className="mut">Nenhuma proposta pendente.</div>}
              {i.propostas.map((p, k) => (
                <div key={p.id} className={`item ${p.prazoVencido ? 'vencida' : ''}`}>
                  <div>
                    <b>
                      {p.unidade} · {p.condomino}
                    </b>
                    <div className="mut">
                      Entrada de {p.percentualEntrada}% + {p.numeroParcelas} parcelas · recebida em{' '}
                      {data(p.criadaEm).slice(0, 5)}
                      {p.prazoVencido && <b style={{ color: 'var(--red)' }}> · prazo vencido</b>}
                    </div>
                  </div>
                  <Link className={`btn ${k === 0 ? '' : 'sec'}`} href={`/propostas/${p.id}`}>
                    Analisar
                  </Link>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h2>Aptas a encaminhar ao advogado</h2>
            <div className="list">
              {i.aptas.length === 0 && <div className="mut">Nenhuma cobrança apta (RGN02).</div>}
              {i.aptas.map((a) => (
                <div key={a.id} className="item">
                  <div>
                    <b>
                      {a.unidade} · {a.condomino}
                    </b>
                    <div className="mut">{a.descricao}</div>
                  </div>
                  <Link className="btn sec" href={`/encaminhar?id=${a.id}`}>
                    Encaminhar
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
