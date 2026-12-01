import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Perfis, SessaoAtual, SessaoUsuario } from '../auth/sessao';
import { ZodPipe } from '../comum/zod.pipe';
import { CobrancasService, FiltroCobrancas, filtroCobrancasSchema } from './cobrancas.service';

@ApiTags('cobrancas')
@Controller('cobrancas')
@Perfis('SINDICO', 'ADMINISTRADORA')
export class CobrancasController {
  constructor(private readonly cobrancas: CobrancasService) {}

  /** TL02 · lista com filtro por situação. */
  @Get()
  listar(@SessaoAtual() s: SessaoUsuario, @Query(new ZodPipe(filtroCobrancasSchema)) f: FiltroCobrancas) {
    return this.cobrancas.listar(s, f);
  }

  /** TL03 · detalhe (aceita o id ou o código da unidade, ex.: C-203). */
  @Get(':id')
  detalhe(@SessaoAtual() s: SessaoUsuario, @Param('id') id: string) {
    return this.cobrancas.detalhe(s, id);
  }

  /** Memória de cálculo por taxa (módulo calculo). */
  @Get(':id/calculo')
  async calculoDaCobranca(@SessaoAtual() s: SessaoUsuario, @Param('id') id: string) {
    const d = await this.cobrancas.detalhe(s, id);
    return d.memoria;
  }
}
