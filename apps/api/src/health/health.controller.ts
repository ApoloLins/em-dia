import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { hoje } from '@emdia/shared';
import { Publico } from '../auth/sessao';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

/** Health check usado pelo Render (healthCheckPath: /health) e pela tela de "acordando" do web. */
@ApiTags('infra')
@Controller()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Publico()
  @Get('health')
  async health() {
    let banco = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      banco = 'indisponivel';
    }
    return {
      status: banco === 'ok' ? 'ok' : 'degradado',
      banco,
      dataCalculo: hoje(env().DEMO_TODAY),
      demo: env().DEMO_MODE,
    };
  }
}
