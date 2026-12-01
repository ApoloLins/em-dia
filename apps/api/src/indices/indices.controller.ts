import { Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Perfis } from '../auth/sessao';
import { IndicesService } from './indices.service';

@ApiTags('indices')
@Controller('indices')
@Perfis('ADMINISTRADORA', 'SINDICO')
export class IndicesController {
  constructor(private readonly indices: IndicesService) {}

  @Get()
  listar() {
    return this.indices.listar();
  }

  /** Busca o INPC no IBGE agora (a tarefa mensal faz o mesmo automaticamente). */
  @Post('inpc/atualizar')
  @Perfis('ADMINISTRADORA')
  @HttpCode(200)
  atualizar() {
    return this.indices.atualizarInpc();
  }
}
