import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';

/**
 * Monólito modular (D06, princípio "Simplicidade"). Os módulos de domínio
 * (auth, condominios, importacao, cobrancas, calculo, acordos, pagamentos,
 * regua, notificacoes, dossie, judicial, indicadores, auditoria, indices)
 * entram nas fases seguintes.
 */
@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
