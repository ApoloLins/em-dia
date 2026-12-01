import Link from 'next/link';
import { rotuloCompetencia } from '@emdia/shared';
import { brl, Chip, data } from '@/components/ui';
import { PagarAVista } from '@/components/PagarAVista';
import { apiGet } from '@/lib/api';
import { MeuDebito } from '@/lib/tipos';

export const dynamic = 'force-dynamic';

/** TL04 · Meu débito (condômino). Só a própria unidade (CA04.1, RGN06). */
export default async function TL04() {
  const r = await apiGet<MeuDebito>('/me/debito', '/');
  if (!r.ok) return <div className="warn">{r.mensagem}</div>;
  const d = r.data;
  if (d.emDia)
    return (
      <div className="ok">
        <b>Tudo em dia.</b> Não há débitos para a sua unidade.
      </div>
    );
  const m = d.memoria;
  const pendente = d.proposta?.situacao === 'PENDENTE';
  const aprovada = d.situacao === 'ACORDO_ATIVO' && d.proposta?.situacao === 'APROVADA';
  return (
    <>
      <div className="mut">
        Olá, {d.primeiroNome} · Unidade {d.unidade}
      </div>
      <div className="mut" style={{ marginTop: 12 }}>
        Débito atualizado em {data(m.dataCalculo)}
        {m.provisorio ? ' (provisório)' : ''}
      </div>
      <div className="big">{brl(m.saldo)}</div>
      <Chip s={d.situacao} />
      {pendente && (
        <div className="note" style={{ marginTop: 14 }}>
          <b>Proposta enviada.</b> Entrada de {brl(d.proposta!.valorEntrada)} + {d.proposta!.numeroParcelas}{' '}
          parcelas de {brl(d.proposta!.valorParcela)}. A síndica responde até{' '}
          {data(d.proposta!.prazoResposta)}.
        </div>
      )}
      {d.proposta?.situacao === 'RECUSADA' && (
        <div className="warn" style={{ marginTop: 14 }}>
          <b>Sua proposta não foi aprovada.</b> Motivo: {d.proposta.motivoRecusa}. Você pode enviar uma nova
          proposta.
        </div>
      )}
      {aprovada && (
        <div style={{ marginTop: 14 }}>
          <div className="ok">
            <b>Acordo ativo.</b> Estas são as suas parcelas:
          </div>
          {d.proposta!.parcelas.map((p) => (
            <div key={p.numero} className="kv" style={{ marginTop: 6 }}>
              <span>
                {p.numero === 0 ? 'Entrada' : `${p.numero}/${d.proposta!.numeroParcelas}`} ·{' '}
                {data(p.vencimento)}
              </span>
              <span>
                {brl(p.valor)} {p.situacao === 'PAGA' ? '✓' : ''}
              </span>
            </div>
          ))}
        </div>
      )}
      <div style={{ margin: '16px 0 8px', fontWeight: 600 }}>{m.taxas.length} taxas em aberto</div>
      {m.taxas.map((t) => (
        <details className="taxa" key={t.competencia}>
          <summary>
            <span>{rotuloCompetencia(t.competencia)}</span>
            <span>{brl(t.total)}</span>
          </summary>
          <div style={{ marginTop: 8 }}>
            <div className="kv">
              <span>Valor da taxa</span>
              <span>{brl(t.valor)}</span>
            </div>
            <div className="kv">
              <span>Correção (INPC)</span>
              <span>{brl(t.correcao)}</span>
            </div>
            <div className="kv">
              <span>Multa de 2%</span>
              <span>{brl(t.multa)}</span>
            </div>
            <div className="kv">
              <span>Juros ({t.dias} dias)</span>
              <span>{brl(t.juros)}</span>
            </div>
          </div>
        </details>
      ))}
      {(d.situacao === 'EM_ABERTO' || d.situacao === 'NOTIFICADA') && (
        <div className="list" style={{ marginTop: 14 }}>
          <Link className="btn full" href="/meu-debito/acordo">
            Propor parcelamento
          </Link>
          <PagarAVista />
        </div>
      )}
      <div className="note" style={{ marginTop: 14 }}>
        Só você vê esta página. Os dados da sua unidade não são exibidos a outros moradores.
      </div>
    </>
  );
}
