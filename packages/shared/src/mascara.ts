/**
 * Mascaramento de contatos (D06: "contatos aparecem mascarados para quem não
 * precisa deles"). Formato igual ao protótipo: r*****@email.com · (81) 9****-1203.
 */

export function mascararEmail(email: string | null | undefined): string {
  if (!email) return '';
  const [usuario, dominio] = email.split('@');
  if (!dominio) return '*****';
  return `${usuario.slice(0, 1)}*****@${dominio}`;
}

export function mascararTelefone(telefone: string | null | undefined): string {
  if (!telefone) return '';
  const dig = telefone.replace(/\D/g, '');
  const local = dig.startsWith('55') && dig.length > 11 ? dig.slice(2) : dig;
  if (local.length < 10) return '****';
  const ddd = local.slice(0, 2);
  const fim = local.slice(-4);
  const primeiro = local.slice(2, 3);
  return `(${ddd}) ${primeiro}****-${fim}`;
}

export function mascararCpf(cpf: string | null | undefined): string {
  if (!cpf) return '';
  const dig = cpf.replace(/\D/g, '');
  if (dig.length !== 11) return '***.***.***-**';
  return `***.${dig.slice(3, 6)}.***-**`;
}
