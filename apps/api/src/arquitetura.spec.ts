/**
 * Teste de arquitetura: NENHUMA parte do código pode alterar Cobranca.situacao
 * diretamente, exceto a máquina de estados (cobranca-estado.service.ts).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const RAIZ = __dirname;
const PERMITIDO = 'cobrancas/cobranca-estado.service.ts';

function arquivosTs(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivosTs(caminho);
    return nome.endsWith('.ts') && !nome.endsWith('.spec.ts') ? [caminho] : [];
  });
}

/** Trecho de uma chamada a partir do "(" até o ")" correspondente. */
function argumentos(texto: string, inicio: number): string {
  let nivel = 0;
  for (let i = inicio; i < texto.length; i++) {
    if (texto[i] === '(') nivel++;
    else if (texto[i] === ')' && --nivel === 0) return texto.slice(inicio, i + 1);
  }
  return texto.slice(inicio);
}

describe('arquitetura', () => {
  it('só o CobrancaEstadoService grava Cobranca.situacao', () => {
    const violacoes: string[] = [];
    for (const arq of arquivosTs(RAIZ)) {
      const rel = relative(RAIZ, arq).replace(/\\/g, '/');
      if (rel === PERMITIDO) continue;
      const texto = readFileSync(arq, 'utf8');
      const re = /\.cobranca\.(update|updateMany|create|createMany|upsert)\s*\(/g;
      for (let m = re.exec(texto); m; m = re.exec(texto)) {
        const args = argumentos(texto, m.index + m[0].length - 1);
        if (/\bsituacao\b/.test(args)) violacoes.push(`${rel}: ${m[0]}`);
      }
      if (/UPDATE\s+"Cobranca"[^;]*"situacao"/i.test(texto))
        violacoes.push(`${rel}: UPDATE "Cobranca" em SQL`);
    }
    expect(violacoes).toEqual([]);
  });

  it('o próprio teste detecta uma violação', () => {
    const exemplo = 'await tx.cobranca.update({ where: { id }, data: { situacao: "QUITADA" } })';
    const re = /\.cobranca\.(update|updateMany|create|createMany|upsert)\s*\(/g;
    const m = re.exec(exemplo)!;
    expect(/\bsituacao\b/.test(argumentos(exemplo, m.index + m[0].length - 1))).toBe(true);
  });
});
