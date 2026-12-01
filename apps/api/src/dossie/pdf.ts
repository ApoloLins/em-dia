/**
 * Gerador mínimo de PDF (texto, Helvetica, WinAnsi), sem dependências externas.
 * Suficiente para o dossiê: títulos e linhas de texto, com quebra de página.
 */
function escapar(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export interface LinhaPdf {
  texto: string;
  negrito?: boolean;
  tamanho?: number;
}

export function gerarPdf(linhas: LinhaPdf[]): Buffer {
  const porPagina = 48;
  const paginas: LinhaPdf[][] = [];
  for (let i = 0; i < linhas.length; i += porPagina) paginas.push(linhas.slice(i, i + porPagina));
  if (paginas.length === 0) paginas.push([]);

  const objs: string[] = [];
  const add = (s: string) => objs.push(s) - 1 + 1; // devolve o número do objeto (1-based)
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('PAGES');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids: number[] = [];
  for (const pg of paginas) {
    let y = 800;
    const conteudo = pg
      .map((l) => {
        const t = l.tamanho ?? (l.negrito ? 12 : 10);
        y -= t + 5;
        return `BT /${l.negrito ? 'F2' : 'F1'} ${t} Tf 50 ${y} Td (${escapar(l.texto)}) Tj ET`;
      })
      .join('\n');
    const stream = add(
      `<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`,
    );
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${stream} 0 R >>`,
      ),
    );
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}
