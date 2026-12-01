import { Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { opcoesCookie } from '../auth/auth.controller';
import { CondominoAcessoService, VALIDADE_LINK_S } from '../auth/condomino-acesso.service';
import { COOKIE_SESSAO, Perfis, Publico, SessaoAtual, SessaoCondomino, SessaoUsuario } from '../auth/sessao';
import { atorUsuario } from '../comum/tipos';
import { ZodPipe } from '../comum/zod.pipe';
import { env } from '../config/env';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import {
  AcordosService,
  PagamentoInput,
  pagamentoSchema,
  PropostaInput,
  propostaSchema,
  recusaSchema,
} from './acordos.service';

const ator = (s: SessaoUsuario) => atorUsuario({ id: s.sub, nome: s.nome, perfil: s.perfil });
const tokenSchema = z.object({ token: z.string().min(10), codigo: z.string().optional() });

@ApiTags('acordos')
@Controller()
export class AcordosController {
  constructor(
    private readonly acordos: AcordosService,
    private readonly acesso: CondominoAcessoService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  private async abrirSessao(res: Response, s: SessaoCondomino) {
    const token = await this.jwt.signAsync(s, { secret: env().JWT_SECRET, expiresIn: VALIDADE_LINK_S });
    res.cookie(COOKIE_SESSAO, token, opcoesCookie(VALIDADE_LINK_S));
    return { unidade: s.codigo };
  }

  // ---------- acesso do condômino (link assinado, CA04.1 e CA04.2) ----------
  @Publico()
  @Post('auth/condomino/link')
  @HttpCode(200)
  async link(
    @Body(new ZodPipe(tokenSchema)) b: z.infer<typeof tokenSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.abrirSessao(res, await this.acesso.entrarPorLink(b.token));
  }

  @Publico()
  @Post('auth/condomino/codigo')
  @HttpCode(200)
  codigo(@Body(new ZodPipe(tokenSchema)) b: z.infer<typeof tokenSchema>) {
    return this.acesso.enviarCodigo(b.token);
  }

  @Publico()
  @Post('auth/condomino/verificar')
  @HttpCode(200)
  async verificar(
    @Body(new ZodPipe(tokenSchema)) b: z.infer<typeof tokenSchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.abrirSessao(res, await this.acesso.verificarCodigo(b.token, b.codigo ?? ''));
  }

  /** Só na demonstração: link de acesso de uma unidade (botão "Condômino" da página inicial). */
  @Publico()
  @Get('demo/link-condomino')
  async linkDemo(@Query('unidade') unidade = 'C-203') {
    if (!env().DEMO_MODE) throw new NotFoundException();
    const u = await this.prisma.unidade.findFirstOrThrow({
      where: { codigo: unidade.toUpperCase(), condominio: { cnpj: '12.345.678/0001-90' } },
    });
    return { link: await this.acesso.gerarLink(u.id) };
  }

  // ---------- condômino ----------
  @Get('me/debito')
  @Perfis('CONDOMINO')
  meuDebito(@SessaoAtual() s: SessaoCondomino) {
    return this.acordos.meuDebito(s.unidadeId, s.condominioId);
  }

  @Post('me/propostas')
  @Perfis('CONDOMINO')
  propor(@SessaoAtual() s: SessaoCondomino, @Body(new ZodPipe(propostaSchema)) b: PropostaInput) {
    return this.acordos.propor(s.unidadeId, s.condominioId, s.codigo, b);
  }

  // ---------- síndico ----------
  @Get('propostas')
  @Perfis('SINDICO')
  listar(@SessaoAtual() s: SessaoUsuario, @Query('situacao') situacao?: string) {
    return this.acordos.listar(s.condominioId, situacao);
  }

  @Get('propostas/:id')
  @Perfis('SINDICO')
  detalhe(@SessaoAtual() s: SessaoUsuario, @Param('id') id: string) {
    return this.acordos.detalhe(s.condominioId, id);
  }

  @Post('propostas/:id/aprovar')
  @Perfis('SINDICO')
  @HttpCode(200)
  aprovar(@SessaoAtual() s: SessaoUsuario, @Param('id') id: string) {
    return this.acordos.aprovar(s.condominioId, id, ator(s));
  }

  @Post('propostas/:id/recusar')
  @Perfis('SINDICO')
  @HttpCode(200)
  recusar(
    @SessaoAtual() s: SessaoUsuario,
    @Param('id') id: string,
    @Body(new ZodPipe(recusaSchema)) b: z.infer<typeof recusaSchema>,
  ) {
    return this.acordos.recusar(s.condominioId, id, b.motivo, ator(s));
  }

  // ---------- administradora ----------
  @Post('cobrancas/:id/pagamentos')
  @Perfis('ADMINISTRADORA')
  pagar(
    @SessaoAtual() s: SessaoUsuario,
    @Param('id') id: string,
    @Body(new ZodPipe(pagamentoSchema)) b: PagamentoInput,
  ) {
    return this.acordos.registrarPagamento(s.condominioId, id, b, ator(s));
  }
}
