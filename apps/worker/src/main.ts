/**
 * Background Worker do Em Dia (Render: emdia-worker).
 * Fase 0: conecta ao Redis e registra a fila "regua". Os processors (lembrete D+5,
 * notificação formal D+30, descumprimento de acordo, INPC mensal e indicadores)
 * são implementados na API e reutilizados aqui na Fase 3.
 */
import { Worker } from 'bullmq';

export const FILA_REGUA = 'regua';

function conexao(url: string) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username || undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

async function main(): Promise<void> {
  const url = process.env.REDIS_URL;
  if (!url) {
    console.error('[worker] REDIS_URL não definida. Encerrando.');
    process.exit(1);
  }
  const worker = new Worker(
    FILA_REGUA,
    async (job) => {
      console.log(`[worker] job ${job.name} recebido (processors chegam na Fase 3)`);
    },
    { connection: conexao(url) },
  );
  worker.on('ready', () => console.log(`[worker] pronto na fila "${FILA_REGUA}"`));
  const encerrar = async () => {
    await worker.close();
    process.exit(0);
  };
  process.on('SIGTERM', encerrar);
  process.on('SIGINT', encerrar);
}

void main();
