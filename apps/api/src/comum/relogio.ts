import { Injectable } from '@nestjs/common';
import { DataISO, hoje } from '@emdia/shared';
import { env } from '../config/env';

/**
 * Relógio injetável. Em demonstração (DEMO_TODAY) a data de cálculo é fixa, para o
 * roteiro sempre mostrar R$ 1.805,21; fora dela, é a data de hoje em America/Recife.
 */
@Injectable()
export class Relogio {
  hoje(): DataISO {
    return hoje(env().DEMO_TODAY);
  }

  agora(): Date {
    const demo = env().DEMO_TODAY;
    if (!demo) return new Date();
    // Mantém a hora real, mas no dia fixo da demonstração (fuso de Recife).
    const hora = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Recife',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());
    return new Date(`${demo}T${hora}-03:00`);
  }
}
