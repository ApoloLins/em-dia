import { z } from 'zod';

/**
 * Variáveis de ambiente da API, validadas na inicialização.
 * Ver apps/api/.env.example para a explicação de cada uma.
 */
const booleano = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  REDIS_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16).default('dev-jwt-secret-troque-em-producao'),
  CONDOMINO_LINK_SECRET: z.string().min(16).default('dev-link-secret-troque-em-producao'),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM: z.string().default('Em Dia <nao-responda@emdia.dev>'),
  WHATSAPP_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_ID: z.string().optional(),
  R2_ENDPOINT: z.string().optional(),
  R2_BUCKET: z.string().optional(),
  R2_ACCESS_KEY: z.string().optional(),
  R2_SECRET_KEY: z.string().optional(),
  DEMO_MODE: booleano,
  DEMO_TODAY: z.string().optional(),
  RUN_WORKER_IN_API: booleano,
});

export type Env = z.infer<typeof schema>;

let cache: Env | null = null;

export function env(): Env {
  if (!cache) {
    const r = schema.safeParse(process.env);
    if (!r.success) {
      throw new Error(
        `Variáveis de ambiente inválidas: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      );
    }
    if (r.data.NODE_ENV === 'production' && r.data.JWT_SECRET.startsWith('dev-')) {
      throw new Error('JWT_SECRET de desenvolvimento não pode ser usado em produção.');
    }
    cache = r.data;
  }
  return cache;
}

/** Só para testes: força a releitura das variáveis. */
export function resetEnvCache(): void {
  cache = null;
}
