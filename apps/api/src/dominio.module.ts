import { Global, Module } from '@nestjs/common';
import { AcordosController } from './acordos/acordos.controller';
import { AcordosService } from './acordos/acordos.service';
import { GestaoController } from './gestao/gestao.controller';
import { GestaoService } from './gestao/gestao.service';
import { AuditoriaService } from './auditoria/auditoria.service';
import { CondominoAcessoService } from './auth/condomino-acesso.service';
import { NotificacoesService } from './notificacoes/notificacoes.service';
import { CalculoController } from './calculo/calculo.controller';
import { CalculoService } from './calculo/calculo.service';
import { CobrancaEstadoService } from './cobrancas/cobranca-estado.service';
import { CobrancasController } from './cobrancas/cobrancas.controller';
import { CobrancasService } from './cobrancas/cobrancas.service';
import { Relogio } from './comum/relogio';
import { ImportacaoController } from './importacao/importacao.controller';
import { ImportacaoService } from './importacao/importacao.service';
import { IndicesController } from './indices/indices.controller';
import { IndicesService } from './indices/indices.service';

/**
 * Módulos de domínio do D06 (monólito modular). Cada pasta é um módulo lógico:
 * auditoria, calculo, cobrancas, importacao, indices. Os demais (acordos, pagamentos,
 * regua, notificacoes, dossie, judicial, indicadores) entram nas fases seguintes.
 */
@Global()
@Module({
  controllers: [
    AcordosController,
    GestaoController,
    CobrancasController,
    CalculoController,
    ImportacaoController,
    IndicesController,
  ],
  providers: [
    AcordosService,
    GestaoService,
    CondominoAcessoService,
    NotificacoesService,
    Relogio,
    AuditoriaService,
    CalculoService,
    CobrancaEstadoService,
    CobrancasService,
    ImportacaoService,
    IndicesService,
  ],
  exports: [Relogio, AuditoriaService, CalculoService, CobrancaEstadoService],
})
export class DominioModule {}
