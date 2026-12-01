import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Perfil } from '@emdia/shared';
import { proibido } from '../comum/erros';
import { env } from '../config/env';
import { CHAVE_PERFIS, CHAVE_PUBLICO, COOKIE_SESSAO, RequisicaoAutenticada, Sessao } from './sessao';

/**
 * Guard global: toda rota exige sessão válida (cookie httpOnly), exceto as @Publico().
 * Em seguida confere o perfil exigido por @Perfis(...): fora dele, 403.
 */
@Injectable()
export class AutenticacaoGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const alvo = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(CHAVE_PUBLICO, alvo)) return true;

    const req = ctx.switchToHttp().getRequest<RequisicaoAutenticada>();
    const token = req.cookies?.[COOKIE_SESSAO] as string | undefined;
    if (!token) throw new UnauthorizedException('Faça login para continuar.');
    try {
      req.sessao = await this.jwt.verifyAsync<Sessao>(token, { secret: env().JWT_SECRET });
    } catch {
      throw new UnauthorizedException('Sua sessão expirou. Faça login novamente.');
    }

    const perfis = this.reflector.getAllAndOverride<Perfil[] | undefined>(CHAVE_PERFIS, alvo);
    if (perfis && !perfis.includes(req.sessao.perfil)) throw proibido();
    return true;
  }
}
