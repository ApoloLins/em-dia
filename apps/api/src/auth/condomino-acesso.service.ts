import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { randomInt } from 'node:crypto';
import { origensWeb } from '../bootstrap';
import { ErroNegocio } from '../comum/erros';
import { env } from '../config/env';
import { NotificacoesService } from '../notificacoes/notificacoes.service';
import { PrismaService } from '../prisma/prisma.service';
import { SessaoCondomino } from './sessao';

interface TokenLink {
  unidadeId: string;
  escopo: 'link-condomino';
}

export const VALIDADE_LINK_S = 7 * 24 * 60 * 60;

/**
 * Acesso do condômino (D06): link assinado com escopo da unidade e validade de 7 dias.
 * Link expirado → código de 6 dígitos enviado pela caixa de saída (CA04.2).
 */
@Injectable()
export class CondominoAcessoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly notificacoes: NotificacoesService,
  ) {}

  async gerarLink(unidadeId: string): Promise<string> {
    const t = await this.jwt.signAsync({ unidadeId, escopo: 'link-condomino' } satisfies TokenLink, {
      secret: env().CONDOMINO_LINK_SECRET,
      expiresIn: VALIDADE_LINK_S,
    });
    return `${origensWeb(env().WEB_ORIGIN)[0]}/acesso?t=${encodeURIComponent(t)}`;
  }

  private async lerToken(token: string, ignorarValidade: boolean): Promise<TokenLink> {
    try {
      const p = await this.jwt.verifyAsync<TokenLink>(token, {
        secret: env().CONDOMINO_LINK_SECRET,
        ignoreExpiration: ignorarValidade,
      });
      if (p.escopo !== 'link-condomino') throw new Error('escopo');
      return p;
    } catch (e) {
      if (!ignorarValidade && e instanceof Error && e.name === 'TokenExpiredError') {
        throw new ErroNegocio(
          401,
          'LINK_EXPIRADO',
          'Este link tem mais de 7 dias. Para sua segurança, enviaremos um código de verificação.',
        );
      }
      throw new ErroNegocio(401, 'LINK_INVALIDO', 'Link inválido. Peça um novo link à administradora.');
    }
  }

  async sessao(unidadeId: string): Promise<SessaoCondomino> {
    const u = await this.prisma.unidade.findUniqueOrThrow({ where: { id: unidadeId } });
    return {
      tipo: 'CONDOMINO',
      sub: u.id,
      unidadeId: u.id,
      codigo: u.codigo,
      condominioId: u.condominioId,
      perfil: 'CONDOMINO',
    };
  }

  /** Link válido → sessão. Link expirado → 401 LINK_EXPIRADO. */
  async entrarPorLink(token: string): Promise<SessaoCondomino> {
    const p = await this.lerToken(token, false);
    return this.sessao(p.unidadeId);
  }

  /** CA04.2: envia código de 6 dígitos (válido por 15 min) ao contato cadastrado da unidade. */
  async enviarCodigo(token: string): Promise<{ destino: string }> {
    const p = await this.lerToken(token, true);
    const cond = await this.prisma.condomino.findFirst({ where: { unidadeId: p.unidadeId, titular: true } });
    const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.codigoVerificacao.create({
      data: {
        unidadeId: p.unidadeId,
        codigoHash: await bcrypt.hash(codigo, 8),
        expiraEm: new Date(Date.now() + 15 * 60_000),
      },
    });
    const destino = cond?.telefone ?? cond?.email ?? 'contato não cadastrado';
    await this.notificacoes.enviar(this.prisma, {
      destinatario: destino,
      assunto: 'Em Dia · código de verificação',
      corpo: `Seu código de verificação é ${codigo}. Ele vale por 15 minutos. Não compartilhe.`,
    });
    return { destino: destino.replace(/.(?=.{4})/g, '*') };
  }

  async verificarCodigo(token: string, codigo: string): Promise<SessaoCondomino> {
    const p = await this.lerToken(token, true);
    const c = await this.prisma.codigoVerificacao.findFirst({
      where: { unidadeId: p.unidadeId, usadoEm: null, expiraEm: { gt: new Date() } },
      orderBy: { criadoEm: 'desc' },
    });
    if (!c || c.tentativas >= 5 || !(await bcrypt.compare(codigo.trim(), c.codigoHash))) {
      if (c)
        await this.prisma.codigoVerificacao.update({
          where: { id: c.id },
          data: { tentativas: { increment: 1 } },
        });
      throw new ErroNegocio(401, 'CODIGO_INVALIDO', 'Código inválido ou expirado.');
    }
    await this.prisma.codigoVerificacao.update({ where: { id: c.id }, data: { usadoEm: new Date() } });
    return this.sessao(p.unidadeId);
  }
}
