import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { LoginInput } from '@emdia/shared';
import { ErroNegocio } from '../comum/erros';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { SessaoUsuario } from './sessao';

/** Duração da sessão dos usuários internos. */
export const DURACAO_SESSAO_S = 8 * 60 * 60;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dados: LoginInput): Promise<{ token: string; sessao: SessaoUsuario }> {
    const u = await this.prisma.usuario.findUnique({ where: { email: dados.email } });
    // Mesma mensagem para e-mail inexistente e senha errada (não revela quais e-mails existem).
    const ok = u && u.ativo && (await bcrypt.compare(dados.senha, u.senhaHash));
    if (!u || !ok) throw new ErroNegocio(401, 'CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos.');
    const sessao: SessaoUsuario = {
      tipo: 'USUARIO',
      sub: u.id,
      nome: u.nome,
      perfil: u.perfil,
      condominioId: u.condominioId,
    };
    const token = await this.jwt.signAsync(sessao, { secret: env().JWT_SECRET, expiresIn: DURACAO_SESSAO_S });
    return { token, sessao };
  }
}
