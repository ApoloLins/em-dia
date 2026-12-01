import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { DominioModule } from './dominio.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';

/** Monólito modular (D06, princípio "Simplicidade"). */
@Module({
  imports: [PrismaModule, AuthModule, DominioModule],
  controllers: [HealthController],
})
export class AppModule {}
