import { z } from 'zod';
import { ehCompetencia, ehDataISO } from './datas';

/** Schemas compartilhados entre a API (validação) e o web (formulários). */

export const dataISO = z.string().refine(ehDataISO, 'Data inválida (use AAAA-MM-DD).');
export const competencia = z.string().refine(ehCompetencia, 'Competência inválida (use AAAA-MM).');
export const valorMonetario = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), 'Valor inválido.');

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Informe um e-mail válido.'),
  senha: z.string().min(1, 'Informe a senha.'),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Linha da planilha de importação (US01): unidade, competência, vencimento e valor. */
export const linhaImportacaoSchema = z.object({
  unidade: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]-\d{3}$/, 'Unidade em formato inválido (ex.: C-203).'),
  competencia,
  vencimento: dataISO,
  valor: valorMonetario,
});
export type LinhaImportacao = z.infer<typeof linhaImportacaoSchema>;
