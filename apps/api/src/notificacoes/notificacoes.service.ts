import { Injectable, Logger } from '@nestjs/common';
import { Db } from '../comum/tipos';
import { env } from '../config/env';

export interface Mensagem {
  destinatario: string;
  assunto: string;
  corpo: string;
  link?: string;
  cobrancaId?: string;
}

/**
 * MessageSender (D06: baixo acoplamento com serviços externos).
 * OutboxAdapter é o padrão: grava na CaixaDeSaida (tela "Caixa de saída" da demo).
 * Com RESEND_API_KEY / WHATSAPP_TOKEN, os adaptadores reais são usados e a mensagem
 * também fica registrada na caixa, para auditoria (RNF05).
 */
@Injectable()
export class NotificacoesService {
  private readonly log = new Logger('Notificacoes');

  async enviar(db: Db, m: Mensagem): Promise<string> {
    const e = env();
    let canal: 'EMAIL' | 'OUTBOX' = 'OUTBOX';
    let status = 'ENVIADA';
    let erro: string | undefined;
    if (e.RESEND_API_KEY && m.destinatario.includes('@')) {
      canal = 'EMAIL';
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${e.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: e.RESEND_FROM,
            to: m.destinatario,
            subject: m.assunto,
            text: m.link ? `${m.corpo}\n\n${m.link}` : m.corpo,
          }),
        });
        if (!r.ok) throw new Error(`Resend HTTP ${r.status}`);
      } catch (x) {
        status = 'FALHOU';
        erro = x instanceof Error ? x.message : String(x);
        this.log.warn(`Falha no envio: ${erro}`);
      }
    }
    const msg = await db.caixaDeSaida.create({
      data: {
        canal,
        destinatario: m.destinatario,
        assunto: m.assunto,
        corpo: m.corpo,
        link: m.link,
        cobrancaId: m.cobrancaId,
        status,
        erro,
      },
    });
    return msg.id;
  }
}
