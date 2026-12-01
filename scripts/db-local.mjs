/**
 * Postgres 16 local SEM Docker (pacote embedded-postgres, instalado pelo pnpm).
 * Os dados ficam em .pgdata/ (ignorada pelo Git). Uso: `pnpm db:local`
 * e deixe o terminal aberto; Ctrl+C desliga o banco.
 *
 * Conexão: postgresql://emdia:emdia@localhost:5432/emdia
 */
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const databaseDir = join(raiz, '.pgdata');
const porta = Number(process.env.PGPORT_LOCAL ?? 5432);

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'emdia',
  password: 'emdia',
  port: porta,
  persistent: true,
  onLog: () => {},
});

const primeiraVez = !existsSync(join(databaseDir, 'PG_VERSION'));
if (primeiraVez) {
  console.log('[db-local] Criando o banco em .pgdata/ (só na primeira vez)...');
  await pg.initialise();
}
await pg.start();
if (primeiraVez) await pg.createDatabase('emdia');

console.log(`[db-local] Postgres pronto: postgresql://emdia:emdia@localhost:${porta}/emdia`);
console.log('[db-local] Deixe este terminal aberto. Ctrl+C para desligar.');

let encerrando = false;
async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  console.log('\n[db-local] Desligando...');
  await pg.stop();
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
setInterval(() => {}, 1 << 30);
