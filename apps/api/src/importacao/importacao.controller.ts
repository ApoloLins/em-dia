import { Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Perfis, SessaoAtual, SessaoUsuario } from '../auth/sessao';
import { atorUsuario } from '../comum/tipos';
import { ImportacaoService } from './importacao.service';

@ApiTags('importacao')
@Controller('importacoes')
export class ImportacaoController {
  constructor(private readonly importacao: ImportacaoService) {}

  /** US01 · só a administradora importa taxas (D06, item 9). */
  @Post()
  @Perfis('ADMINISTRADORA')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { arquivo: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('arquivo', { limits: { fileSize: 5 * 1024 * 1024 } }))
  importar(@SessaoAtual() s: SessaoUsuario, @UploadedFile() arquivo: Express.Multer.File) {
    return this.importacao.importar(
      s.condominioId,
      arquivo,
      atorUsuario({ id: s.sub, nome: s.nome, perfil: s.perfil }),
    );
  }
}
