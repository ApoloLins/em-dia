import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import { Perfil } from '@emdia/shared';

export const COOKIE_SESSAO = 'emdia_sessao';

/** Sessão de usuário interno (Síndico, Administradora, Advogado). */
export interface SessaoUsuario {
  tipo: 'USUARIO';
  sub: string;
  nome: string;
  perfil: Exclude<Perfil, 'CONDOMINO'>;
  condominioId: string;
}

/** Sessão do condômino (link assinado): escopo de UMA unidade (Fase 2). */
export interface SessaoCondomino {
  tipo: 'CONDOMINO';
  sub: string; // unidadeId
  unidadeId: string;
  codigo: string;
  condominioId: string;
  perfil: 'CONDOMINO';
}

export type Sessao = SessaoUsuario | SessaoCondomino;

export interface RequisicaoAutenticada extends Request {
  sessao?: Sessao;
}

export const CHAVE_PUBLICO = 'emdia:publico';
export const CHAVE_PERFIS = 'emdia:perfis';

/** Rota sem autenticação. */
export const Publico = () => SetMetadata(CHAVE_PUBLICO, true);

/** Perfis autorizados; fora deles a resposta é 403 (RNF02). */
export const Perfis = (...perfis: Perfil[]) => SetMetadata(CHAVE_PERFIS, perfis);

export const SessaoAtual = createParamDecorator((_: unknown, ctx: ExecutionContext): Sessao | undefined => {
  return ctx.switchToHttp().getRequest<RequisicaoAutenticada>().sessao;
});
