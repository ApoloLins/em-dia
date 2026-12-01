import { Body, Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { Perfis, SessaoAtual, SessaoUsuario } from '../auth/sessao';
import { atorUsuario } from '../comum/tipos';
import { ZodPipe } from '../comum/zod.pipe';
import { GestaoService } from './gestao.service';

const ator = (s: SessaoUsuario) => atorUsuario({ id: s.sub, nome: s.nome, perfil: s.perfil });
const encaminharSchema = z.object({ advogadoId: z.string().optional() });
const andamentoSchema = z.object({
  tipo: z.string(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.'),
  descricao: z.string().default(''),
});

@ApiTags('gestao')
@Controller()
export class GestaoController {
  constructor(private readonly g: GestaoService) {}

  /** TL01 · painel (US10). */
  @Get('indicadores')
  @Perfis('SINDICO')
  indicadores(@SessaoAtual() s: SessaoUsuario) {
    return this.g.indicadores(s.condominioId);
  }

  /** TL07 · conferência do dossiê. */
  @Get('encaminhamentos')
  @Perfis('SINDICO')
  previa(@SessaoAtual() s: SessaoUsuario) {
    return this.g.previaEncaminhamento(s.condominioId);
  }

  /** UC08 · só o síndico encaminha (D06, item 9). */
  @Post('cobrancas/:id/encaminhar')
  @Perfis('SINDICO')
  @HttpCode(200)
  encaminhar(
    @SessaoAtual() s: SessaoUsuario,
    @Param('id') id: string,
    @Body(new ZodPipe(encaminharSchema)) b: z.infer<typeof encaminharSchema>,
  ) {
    return this.g.encaminhar(s.condominioId, id, b.advogadoId, ator(s));
  }

  /** TL08 · casos do advogado logado. */
  @Get('judicial/casos')
  @Perfis('ADVOGADO')
  casos(@SessaoAtual() s: SessaoUsuario) {
    return this.g.casos(s.sub);
  }

  @Post('judicial/casos/:id/recebimento')
  @Perfis('ADVOGADO')
  @HttpCode(200)
  recebimento(@SessaoAtual() s: SessaoUsuario, @Param('id') id: string) {
    return this.g.confirmarRecebimento(s.sub, id, ator(s));
  }

  @Post('judicial/casos/:id/andamentos')
  @Perfis('ADVOGADO')
  andamento(
    @SessaoAtual() s: SessaoUsuario,
    @Param('id') id: string,
    @Body(new ZodPipe(andamentoSchema)) b: z.infer<typeof andamentoSchema>,
  ) {
    return this.g.andamento(s.sub, id, b, ator(s));
  }

  /** Download do dossiê: advogado (só os dele) e síndico. */
  @Get('dossies/:id/arquivo')
  @Perfis('ADVOGADO', 'SINDICO')
  async dossie(@SessaoAtual() s: SessaoUsuario, @Param('id') id: string, @Res() res: Response) {
    const a = await this.g.arquivoDossie(s.perfil === 'ADVOGADO' ? s.sub : null, s.condominioId, id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${a.nome}"`);
    res.send(a.conteudo);
  }

  /** Caixa de saída (demonstração): mensagens enviadas e links. */
  @Get('caixa-de-saida')
  @Perfis('ADMINISTRADORA', 'SINDICO')
  caixa(@SessaoAtual() s: SessaoUsuario) {
    return this.g.caixaDeSaida(s.condominioId);
  }
}
