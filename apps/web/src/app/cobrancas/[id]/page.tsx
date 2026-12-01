import { rotuloCompetencia, Situacao } from '@emdia/shared';
import { brl, Chip, data, dataHora, Erro, Shell, Topo } from '@/components/ui';
import { RegistrarPagamento } from '@/components/RegistrarPagamento';
import { apiGet } from '@/lib/api';
import { perfilAtual } from '@/lib/sessao';
import { Memoria, Parcela } from '@/lib/tipos';

export const dynamic = 'force-dynamic';

interface Detalhe {
  id: string;
  unidade: string;
  situacao: Situacao;
  condomino: { nome: string; email: string | null; telefone: string | null } | null;
  cienciaRegistrada: boolean;
  memoria: Memoria;
  eventos: { dataHora: string; descricao: string; usuario: string }[];
  propostas: { situacao: string; numeroParcelas: number; parcelas: Parcela[] }[];
}

const SIT_PARCELA = {
  A_VENCER: ['A vencer', 's-notificada'],
  PAGA: ['Paga', 's-quitada'],
  VENCIDA: ['Vencida', 's-aberto'],
} as const;

/** TL03 · Detalhe da cobrança: memória de cálculo, linha do tempo, parcelas e ações. */
export default async function TL03({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const perfil = await perfilAtual();
  const r = await apiGet<Detalhe>(`/cobrancas/${id}`);
  if (!r.ok || !perfil) return <Erro mensagem={r.ok ? 'Sessão inválida.' : r.mensagem} />;
  const c = r.data;
  const m = c.memoria;
  const acordo = c.propostas.find((p) => p.situacao === 'APROVADA');
  const podePagar =
    perfil === 'ADMINISTRADORA' &&
    !['QUITADA', 'ENCERRADA', 'EM_NEGOCIACAO', 'ACORDO_DESCUMPRIDO'].includes(c.situacao);
  return (
    <Shell perfil={perfil} ativo="/cobrancas">
      <Topo
        code={`TL03 · ${perfil === 'ADMINISTRADORA' ? 'Administradora' : 'Síndico'}`}
        titulo={`Cobrança ${c.unidade} · ${c.condomino?.nome ?? ''}`}
        sub={`Débito calculado em ${data(m.dataCalculo)}${m.provisorio ? ' (provisório: índice do mês ainda não publicado)' : ''} · multa de 2%, juros de 1% ao mês pro rata e correção pelo INPC`}
        direita={<Chip s={c.situacao} />}
      />
      <div className="grid g2">
        <div className="card">
          <h2>Taxas e memória de cálculo</h2>
          <table className="t">
            <thead>
              <tr>
                <th>Competência</th>
                <th className="num">Dias</th>
                <th className="num">Valor</th>
                <th className="num">Correção</th>
                <th className="num">Multa</th>
                <th className="num">Juros</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {m.taxas.map((t) => (
                <tr key={t.competencia}>
                  <td>{rotuloCompetencia(t.competencia)}</td>
                  <td className="num">{t.dias}</td>
                  <td className="num">{brl(t.valor)}</td>
                  <td className="num">{brl(t.correcao)}</td>
                  <td className="num">{brl(t.multa)}</td>
                  <td className="num">{brl(t.juros)}</td>
                  <td className="num">
                    <b>{brl(t.total)}</b>
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={6}>
                  <b>Débito atualizado</b>
                </td>
                <td className="num">
                  <b>{brl(m.total)}</b>
                </td>
              </tr>
              {m.totalPago !== '0.00' && (
                <>
                  <tr>
                    <td colSpan={6}>Pagamentos recebidos</td>
                    <td className="num">− {brl(m.totalPago)}</td>
                  </tr>
                  <tr>
                    <td colSpan={6}>
                      <b>Saldo devedor</b>
                    </td>
                    <td className="num">
                      <b>{brl(m.saldo)}</b>
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
          {acordo && (
            <>
              <h2 style={{ marginTop: 18 }}>Parcelas do acordo</h2>
              <table className="t">
                <thead>
                  <tr>
                    <th>Parcela</th>
                    <th>Vencimento</th>
                    <th className="num">Valor</th>
                    <th>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {acordo.parcelas.map((p) => (
                    <tr key={p.numero}>
                      <td>{p.numero === 0 ? 'Entrada' : `${p.numero}/${acordo.numeroParcelas}`}</td>
                      <td>{data(p.vencimento)}</td>
                      <td className="num">{brl(p.valor)}</td>
                      <td>
                        <span className={`chip ${SIT_PARCELA[p.situacao][1]}`}>
                          {SIT_PARCELA[p.situacao][0]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card">
            <h2>Linha do tempo</h2>
            <ul className="timeline">
              {c.eventos.map((e, i) => (
                <li key={i}>
                  <b>{e.descricao}</b>
                  <span className="mut">
                    {dataHora(e.dataHora)} · {e.usuario}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mut">Registros permanentes: nenhum evento pode ser apagado (RNF05).</div>
          </div>
          <div className="card">
            <h2>Ações</h2>
            <div className="list">
              {podePagar && <RegistrarPagamento cobrancaId={c.id} unidade={c.unidade} saldo={m.saldo} />}
              <button
                className="btn sec"
                disabled
                title={
                  c.cienciaRegistrada
                    ? 'Notificação formal já enviada e com ciência'
                    : 'Disponível com a régua (Fase 3)'
                }
              >
                Enviar notificação formal
              </button>
              {c.condomino && (
                <div className="mut">
                  Contato: {c.condomino.email} · {c.condomino.telefone}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
