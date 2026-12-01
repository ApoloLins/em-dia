import { HttpException } from '@nestjs/common';
import { proximaSituacao } from '@emdia/shared';
import { z } from 'zod';
import { invalido } from './erros';
import { FiltroErros } from './filtro-erros';
import { interpretarSidra } from '../indices/indices.service';

describe('FiltroErros', () => {
  const f = new FiltroErros();

  it('transição fora do diagrama vira HTTP 409 com a mensagem da regra', () => {
    let erro: unknown;
    try {
      proximaSituacao('QUITADA', 'APROVAR');
    } catch (e) {
      erro = e;
    }
    expect(f.converter(erro)).toMatchObject({ status: 409, codigo: 'TRANSICAO_INVALIDA' });
  });

  it('regra de negócio, validação Zod e HttpException', () => {
    expect(f.converter(invalido('X', 'msg'))).toMatchObject({ status: 422, codigo: 'X', mensagem: 'msg' });
    const zod = z.object({ email: z.string().email('Informe um e-mail válido.') }).safeParse({ email: 'x' });
    expect(f.converter(!zod.success && zod.error)).toMatchObject({
      status: 400,
      codigo: 'VALIDACAO',
      mensagem: 'Informe um e-mail válido.',
    });
    expect(f.converter(new HttpException('Proibido', 403))).toMatchObject({
      status: 403,
      codigo: 'PROIBIDO',
    });
    expect(f.converter(new Error('x'))).toMatchObject({ status: 500, codigo: 'ERRO_INTERNO' });
  });
});

describe('IBGE SIDRA', () => {
  it('converte a resposta da tabela 1736 em variações mensais (fração)', () => {
    const resposta = [
      { D3C: 'Mês (Código)', V: 'Valor' },
      { D3C: '202610', V: '0.31' },
      { D3C: '202611', V: '0.18' },
      { D3C: '202612', V: '...' },
    ];
    expect(interpretarSidra(resposta)).toEqual([
      { competencia: '2026-10', variacao: '0.00310000' },
      { competencia: '2026-11', variacao: '0.00180000' },
    ]);
    expect(() => interpretarSidra({ erro: true })).toThrow();
  });
});
