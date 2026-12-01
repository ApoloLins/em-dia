import { describe, expect, it } from 'vitest';
import { SITUACOES, Situacao } from './enums';
import {
  ContextoTransicao,
  EventoCobranca,
  proximaSituacao,
  TRANSICOES_DO_DIAGRAMA,
  TransicaoInvalidaError,
} from './estados';

/** Contexto que satisfaz todas as guardas. */
const TUDO_OK: ContextoTransicao = {
  atrasoDias: 120,
  cienciaRegistrada: true,
  dentroLimites: true,
  ultimaParcelaPaga: true,
  valorCobreDebito: true,
  diasParcelaAtrasada: 40,
  perfil: 'ADVOGADO',
};

function erro(de: Situacao | null, ev: EventoCobranca, ctx: ContextoTransicao = TUDO_OK) {
  try {
    proximaSituacao(de, ev, ctx);
  } catch (e) {
    return e as TransicaoInvalidaError;
  }
  throw new Error(`Era esperada recusa para ${de} + ${ev}`);
}

describe('transições do diagrama do D03', () => {
  it.each([
    [null, 'REGISTRAR_TAXA', {}, 'EM_ABERTO'],
    ['EM_ABERTO', 'NOTIFICAR', { atrasoDias: 30 }, 'NOTIFICADA'],
    ['EM_ABERTO', 'PROPOR_ACORDO', { dentroLimites: true }, 'EM_NEGOCIACAO'],
    ['NOTIFICADA', 'PROPOR_ACORDO', { dentroLimites: true }, 'EM_NEGOCIACAO'],
    ['EM_NEGOCIACAO', 'APROVAR', {}, 'ACORDO_ATIVO'],
    ['EM_NEGOCIACAO', 'RECUSAR', { cienciaRegistrada: true }, 'NOTIFICADA'],
    ['EM_NEGOCIACAO', 'RECUSAR', { cienciaRegistrada: false }, 'EM_ABERTO'],
    ['ACORDO_ATIVO', 'REGISTRAR_PAGAMENTO', { ultimaParcelaPaga: true }, 'QUITADA'],
    ['ACORDO_ATIVO', 'VENCER', { diasParcelaAtrasada: 31 }, 'ACORDO_DESCUMPRIDO'],
    ['NOTIFICADA', 'ENCAMINHAR', { cienciaRegistrada: true, atrasoDias: 90 }, 'JUDICIALIZADA'],
    ['ACORDO_DESCUMPRIDO', 'ENCAMINHAR', {}, 'JUDICIALIZADA'],
    ['EM_ABERTO', 'REGISTRAR_PAGAMENTO', { valorCobreDebito: true }, 'QUITADA'],
    ['NOTIFICADA', 'REGISTRAR_PAGAMENTO', { valorCobreDebito: true }, 'QUITADA'],
    ['JUDICIALIZADA', 'REGISTRAR_QUITACAO', { perfil: 'ADVOGADO' }, 'QUITADA'],
    ['JUDICIALIZADA', 'EXTINGUIR', { perfil: 'ADVOGADO' }, 'ENCERRADA'],
  ] as const)('%s + %s → %s', (de, ev, ctx, para) => {
    expect(proximaSituacao(de, ev, ctx)).toBe(para);
  });

  it('qualquer par (situação, evento) fora do diagrama é recusado', () => {
    const permitidos = new Set(TRANSICOES_DO_DIAGRAMA.map(([de, ev]) => `${de}|${ev}`));
    const eventos = Object.values(EventoCobranca);
    let recusados = 0;
    for (const de of [null, ...SITUACOES]) {
      for (const ev of eventos) {
        if (permitidos.has(`${de}|${ev}`)) continue;
        expect(() => proximaSituacao(de, ev, TUDO_OK)).toThrow(TransicaoInvalidaError);
        recusados++;
      }
    }
    // 9 situações (incluindo "inexistente") × 10 eventos, menos os pares do diagrama
    expect(recusados).toBe(9 * 10 - permitidos.size);
    expect(permitidos.size).toBe(14);
  });

  it('estados finais não têm saída', () => {
    for (const ev of Object.values(EventoCobranca)) {
      expect(() => proximaSituacao('QUITADA', ev, TUDO_OK)).toThrow(TransicaoInvalidaError);
      expect(() => proximaSituacao('ENCERRADA', ev, TUDO_OK)).toThrow(TransicaoInvalidaError);
    }
  });
});

describe('guardas', () => {
  it('notificar exige 30 dias de atraso', () => {
    expect(erro('EM_ABERTO', 'NOTIFICAR', { atrasoDias: 29 }).codigo).toBe('GUARDA');
  });

  it('CA05.3: proposta pendente bloqueia nova proposta', () => {
    const e = erro('EM_NEGOCIACAO', 'PROPOR_ACORDO');
    expect(e.codigo).toBe('PROPOSTA_PENDENTE');
    expect(e.message).toMatch(/aguardando a decisão/);
  });

  it('proposta fora dos limites da RGN03', () => {
    expect(erro('NOTIFICADA', 'PROPOR_ACORDO', { dentroLimites: false }).codigo).toBe('RGN03');
  });

  it('CA08.2: sem ciência e sem 90 dias, mensagem igual à do protótipo', () => {
    const e = erro('EM_ABERTO', 'ENCAMINHAR', { cienciaRegistrada: false, atrasoDias: 60 });
    expect(e.codigo).toBe('RGN02');
    expect(e.message).toBe(
      'Encaminhamento bloqueado. Esta cobrança não tem notificação formal com ciência registrada e a taxa mais antiga não completou 90 dias de atraso (RGN02). Envie a notificação pela tela da cobrança.',
    );
  });

  it('RGN02: com ciência mas menos de 90 dias, e com 90 dias mas sem ciência', () => {
    expect(erro('NOTIFICADA', 'ENCAMINHAR', { cienciaRegistrada: true, atrasoDias: 89 }).message).toMatch(
      /89 dias de atraso/,
    );
    expect(erro('NOTIFICADA', 'ENCAMINHAR', { cienciaRegistrada: false, atrasoDias: 200 }).message).toMatch(
      /não tem notificação formal com ciência registrada \(RGN02\)/,
    );
  });

  it('RGN04: acordo só rompe com parcela vencida há mais de 30 dias', () => {
    expect(erro('ACORDO_ATIVO', 'VENCER', { diasParcelaAtrasada: 30 }).codigo).toBe('RGN04');
  });

  it('RGN05: pagamento insuficiente, parcela que não é a última e cobrança judicializada', () => {
    expect(erro('EM_ABERTO', 'REGISTRAR_PAGAMENTO', { valorCobreDebito: false }).codigo).toBe('RGN05');
    expect(erro('ACORDO_ATIVO', 'REGISTRAR_PAGAMENTO', { ultimaParcelaPaga: false }).codigo).toBe('RGN05');
    expect(erro('JUDICIALIZADA', 'REGISTRAR_PAGAMENTO').codigo).toBe('RGN05');
  });

  it('só o advogado quita ou extingue a cobrança judicializada', () => {
    expect(erro('JUDICIALIZADA', 'REGISTRAR_QUITACAO', { perfil: 'SINDICO' }).codigo).toBe('RGN05');
    expect(erro('JUDICIALIZADA', 'EXTINGUIR', { perfil: 'ADMINISTRADORA' }).codigo).toBe('RGN05');
  });

  it('mensagem genérica cita a situação atual', () => {
    expect(erro('QUITADA', 'APROVAR').message).toBe(
      'A cobrança está na situação "Quitada" e não pode ter acordo aprovado.',
    );
    expect(erro(null, 'APROVAR').message).toMatch(/inexistente/);
  });
});
