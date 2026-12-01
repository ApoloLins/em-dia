import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Response } from 'express';
import { LoginInput, loginSchema } from '@emdia/shared';
import { ZodPipe } from '../comum/zod.pipe';
import { env } from '../config/env';
import { AuthService, DURACAO_SESSAO_S } from './auth.service';
import { COOKIE_SESSAO, Publico, Sessao, SessaoAtual } from './sessao';

export function opcoesCookie(maxAgeS: number): CookieOptions {
  return {
    httpOnly: true,
    // Secure em produção (HTTPS no Render); em localhost o navegador recusaria o cookie.
    secure: env().NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeS * 1000,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico()
  @Post('login')
  @HttpCode(200)
  async login(@Body(new ZodPipe(loginSchema)) dados: LoginInput, @Res({ passthrough: true }) res: Response) {
    const { token, sessao } = await this.auth.login(dados);
    res.cookie(COOKIE_SESSAO, token, opcoesCookie(DURACAO_SESSAO_S));
    return { nome: sessao.nome, perfil: sessao.perfil };
  }

  @Publico()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(COOKIE_SESSAO, { ...opcoesCookie(0), maxAge: undefined });
  }

  @Get('me')
  me(@SessaoAtual() sessao: Sessao) {
    if (sessao.tipo === 'CONDOMINO') return { perfil: sessao.perfil, unidade: sessao.codigo };
    return { nome: sessao.nome, perfil: sessao.perfil };
  }
}
