import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { calcularTaxa, competencia, dataISO, valorMonetario } from '@emdia/shared';
import { z } from 'zod';
import { SessaoAtual, Sessao } from '../auth/sessao';
import { Relogio } from '../comum/relogio';
import { ZodPipe } from '../comum/zod.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { CalculoService } from './calculo.service';

const simularTaxaSchema = z.object({
  competencia,
  vencimento: dataISO,
  valor: valorMonetario,
  dataCalculo: dataISO.optional(),
});

/** Expõe o motor de cálculo: simulação de uma taxa com os parâmetros do condomínio. */
@ApiTags('calculo')
@Controller('calculo')
export class CalculoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calculo: CalculoService,
    private readonly relogio: Relogio,
  ) {}

  @Post('taxa')
  @HttpCode(200)
  async simularTaxa(
    @SessaoAtual() s: Sessao,
    @Body(new ZodPipe(simularTaxaSchema)) b: z.infer<typeof simularTaxaSchema>,
  ) {
    const cond = await this.prisma.condominio.findUniqueOrThrow({ where: { id: s.condominioId } });
    const serie = await this.calculo.serie(this.prisma, cond.indiceCorrecao);
    return calcularTaxa(
      { competencia: b.competencia, vencimento: b.vencimento, valor: b.valor },
      { percentualMulta: cond.percentualMulta.toString(), jurosMensal: cond.jurosMensal.toString() },
      serie,
      b.dataCalculo ?? this.relogio.hoje(),
    );
  }
}
