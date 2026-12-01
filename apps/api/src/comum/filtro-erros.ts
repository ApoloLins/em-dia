import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TransicaoInvalidaError } from '@emdia/shared';
import type { Response } from 'express';
import { ZodError } from 'zod';
import { ErroNegocio } from './erros';

export interface CorpoErro {
  status: number;
  codigo: string;
  mensagem: string;
  detalhes?: unknown;
}

/**
 * Converte qualquer erro em { status, codigo, mensagem, detalhes }.
 * - Transição fora do diagrama de estados → 409 (enunciado, seção 5)
 * - Regras de negócio → status do ErroNegocio
 * - Validação Zod → 400 com a lista de campos
 */
@Catch()
export class FiltroErros implements ExceptionFilter {
  private readonly log = new Logger('Erros');

  catch(erro: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const corpo = this.converter(erro);
    if (corpo.status >= 500) this.log.error(erro instanceof Error ? erro.stack : String(erro));
    res.status(corpo.status).json(corpo);
  }

  converter(erro: unknown): CorpoErro {
    if (erro instanceof TransicaoInvalidaError) {
      return {
        status: 409,
        codigo: erro.codigo,
        mensagem: erro.message,
        detalhes: { situacao: erro.de, evento: erro.evento },
      };
    }
    if (erro instanceof ErroNegocio) {
      return { status: erro.status, codigo: erro.codigo, mensagem: erro.message, detalhes: erro.detalhes };
    }
    if (erro instanceof ZodError) {
      return {
        status: 400,
        codigo: 'VALIDACAO',
        mensagem: erro.issues[0]?.message ?? 'Dados inválidos.',
        detalhes: erro.issues.map((i) => ({ campo: i.path.join('.'), mensagem: i.message })),
      };
    }
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
      return { status: 409, codigo: 'DUPLICADO', mensagem: 'Registro duplicado.' };
    }
    if (erro instanceof HttpException) {
      const status = erro.getStatus();
      const resp = erro.getResponse();
      const mensagem =
        typeof resp === 'string'
          ? resp
          : Array.isArray((resp as { message?: unknown }).message)
            ? String((resp as { message: string[] }).message[0])
            : String((resp as { message?: string }).message ?? erro.message);
      const codigo = status === 401 ? 'NAO_AUTENTICADO' : status === 403 ? 'PROIBIDO' : `HTTP_${status}`;
      return { status, codigo, mensagem };
    }
    return { status: 500, codigo: 'ERRO_INTERNO', mensagem: 'Erro inesperado. Tente novamente.' };
  }
}
