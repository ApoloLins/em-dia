# Em Dia

Cobrança condominial organizada, do vencimento à quitação. Projeto da N2 de Análise e Projeto de Sistemas
(Apolo Lins Mendes). A documentação (D01 a D07) e o protótipo navegável estão em [`docs/`](docs/).

## Produção (Render, região virginia, plano gratuito)

| Serviço | URL                                                                      |
| ------- | ------------------------------------------------------------------------ |
| Web     | https://emdia-web.onrender.com                                           |
| API     | https://emdia-api.onrender.com (Swagger em `/docs`, health em `/health`) |

No plano gratuito os serviços dormem após 15 min sem acesso; o primeiro acesso leva cerca de 1 minuto (a tela
de login mostra "Acordando o servidor…").

## Roteiro da demonstração (D05)

1. Página inicial → **Condômino**: abre a C-203 pelo link assinado (R$ 1.805,21, 4 taxas).
2. **Propor parcelamento**: entrada de 10% mostra "A entrada mínima é de 20% do débito (R$ 361,04)."; envie 20% + 6.
3. **Síndico** (`sindica@emdia.dev`): painel TL01 → Analisar → Recusar sem motivo ("Escreva o motivo da recusa.") →
   Aprovar.
4. **Administradora** (`adm@emdia.dev`): TL02 → C-203 em Acordo ativo, entrada de R$ 361,04, cinco parcelas de
   R$ 240,70 e a última de R$ 240,67 (ajuste de centavos para a soma fechar com o débito).
5. Opcional: TL07 (A-101 é encaminhada com dossiê em PDF; D-305 é bloqueada pela RGN02) e TL08 (`advogado@emdia.dev`).

Para repetir o roteiro, restaure a demonstração (o banco de produção só aceita isso de quem tem acesso a ele):
no seu computador, `DATABASE_URL=<External Database URL do emdia-db> pnpm db:reset-demo`.

## Rastreabilidade RF → módulo → tela → teste

| RF                          | Módulo da API                           | Tela                  | Teste automatizado                                                                |
| --------------------------- | --------------------------------------- | --------------------- | --------------------------------------------------------------------------------- |
| RF01 Registrar taxas        | `importacao`                            | TL02 (Importar)       | `importacao.e2e-spec.ts` (CA01.1, CA01.2)                                         |
| RF02 Calcular débito        | `calculo` + motor em `packages/shared`  | TL03, TL04            | `motor.test.ts`, `cobrancas.e2e-spec.ts` (CA02.1, CA02.2)                         |
| RF03 Régua de cobrança      | `notificacoes` (Outbox/Resend)          | Caixa de saída        | parcial (ver pendências)                                                          |
| RF04 Consultar débito       | `acordos` (`/me/debito`), `auth` (link) | TL04                  | `roteiro.e2e-spec.ts` (CA04.1, CA04.2)                                            |
| RF05 Propor acordo          | `acordos`                               | TL05                  | `roteiro.e2e-spec.ts` (CA05.1 a CA05.3)                                           |
| RF06 Analisar proposta      | `acordos`                               | TL06                  | `roteiro.e2e-spec.ts` (CA06.1, CA06.2), `judicial.e2e-spec.ts` (CA06.3 no painel) |
| RF07 Registrar pagamento    | `acordos` (pagamentos)                  | TL03                  | `roteiro.e2e-spec.ts` (CA07.1, CA07.2)                                            |
| RF08 Encaminhar ao advogado | `gestao` + `dossie` (PDF)               | TL07                  | `judicial.e2e-spec.ts` (CA08.1, CA08.2)                                           |
| RF09 Andamento judicial     | `gestao` (judicial)                     | TL08                  | `judicial.e2e-spec.ts`                                                            |
| RF10 Painel                 | `gestao` (indicadores)                  | TL01                  | `judicial.e2e-spec.ts`                                                            |
| RNF02 Perfis                | `auth` (guards)                         | todas                 | 403 por perfil em `roteiro`, `importacao`, `judicial`                             |
| RNF05 Auditoria             | `auditoria` + trigger SQL               | TL03 (linha do tempo) | `banco.e2e-spec.ts`                                                               |
| Máquina de estados          | `cobrancas/cobranca-estado.service.ts`  | —                     | `estados.test.ts`, `arquitetura.spec.ts`                                          |

## Pendências (com o motivo)

- **Régua automática com BullMQ (US03) e indicadores pré-calculados**: não implementados por falta de tempo. O painel
  calcula na hora; as notificações do seed foram geradas pela máquina de estados. O worker é só um esqueleto.
- **Teste de carga k6 com 500 unidades**: não executado.
- **Playwright** (interface): o roteiro foi coberto por testes e2e da API, não do navegador.
- **Configurações do condomínio** (tela) e **armazenamento R2**: os arquivos ficam no Postgres (adaptador padrão).
- **Backups (RNF04)**: o Postgres gratuito do Render não tem backup e expira em 30 dias; em plano pago há PITR
  (3 a 7 dias). Até lá, use `pg_dump "<External Database URL>" > backup.sql` e restaure com `psql ... < backup.sql`.
- **Domínio próprio**: Render → emdia-web → Settings → Custom Domains; depois atualize `WEB_ORIGIN` da API.

## Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    U[Síndico · Administradora · Advogado · Condômino]
  end
  subgraph Render["Render · região virginia"]
    W["emdia-web<br/>Next.js 15"]
    A["emdia-api<br/>NestJS 10 + Prisma"]
    K[("emdia-redis<br/>Key Value / BullMQ")]
    P[("emdia-db<br/>PostgreSQL 16")]
    WK["emdia-worker<br/>BullMQ (plano pago)"]
  end
  R2[(Cloudflare R2<br/>opcional)]
  EXT["Resend · WhatsApp Cloud API · IBGE SIDRA"]
  U -->|HTTPS| W
  W -->|"proxy /api/*"| A
  A --> P
  A --> K
  WK --> K
  WK --> P
  A -.-> R2
  A -.-> EXT
```

| Pasta             | Conteúdo                                                                          |
| ----------------- | --------------------------------------------------------------------------------- |
| `apps/web`        | Next.js 15 (App Router, Tailwind). Telas TL01 a TL08, login, caixa de saída       |
| `apps/api`        | NestJS 10, Prisma (schema, migrations, seed), Swagger em `/docs`, `/health`       |
| `apps/worker`     | Processo BullMQ (régua de cobrança e tarefas agendadas)                           |
| `packages/shared` | Enums, schemas Zod, utilitários de dinheiro e datas e o motor de cálculo (Fase 1) |

## Como rodar localmente

Pré-requisitos: Node 22 LTS (funciona no 20+) e pnpm 9. **Não é preciso Docker**: o Postgres 16 local vem
como dependência do projeto (`embedded-postgres`) e grava os dados em `.pgdata/`.

```bash
pnpm install
pnpm db:local          # em um terminal separado; deixe aberto (Ctrl+C desliga o banco)
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
pnpm db:migrate        # aplica as migrations
pnpm db:seed           # dados de demonstração (idempotente)
pnpm dev               # web em :3000, API em :4000 (Swagger em http://localhost:4000/docs)
```

`pnpm db:reset-demo` apaga o banco e recria a demonstração (use antes da apresentação). O Prisma recusa esse
comando quando ele é disparado por um agente de IA; rode-o você mesmo no terminal.

Data de cálculo da demonstração: `DEMO_TODAY=2026-12-01`. Com ela, a C-203 mostra sempre R$ 1.805,21 (o valor dos
testes do motor). Sem ela, o cálculo usa a data de hoje em America/Recife.

Alternativa com Docker (quem já tiver): `docker compose up -d` sobe Postgres 16 e Redis 7 nas mesmas portas.

## Testes

```bash
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @emdia/shared test:coverage   # cobertura mínima de 80% (definição de pronto do D07)
pnpm --filter api test:e2e                  # integração com o banco (exige pnpm db:local e db:migrate)
```

## Credenciais da demonstração

| Perfil         | E-mail                                                                | Senha     |
| -------------- | --------------------------------------------------------------------- | --------- |
| Síndica        | sindica@emdia.dev                                                     | Demo@2026 |
| Administradora | adm@emdia.dev                                                         | Demo@2026 |
| Advogado       | advogado@emdia.dev                                                    | Demo@2026 |
| Condômino      | link assinado (C-203), impresso pelo seed e visível na Caixa de saída | —         |

## Decisões de arquitetura

ADR01 a ADR04 estão no D06. Acrescentada nesta implementação:

**ADR05 · Front-end também hospedado no Render (Web Service Node), em vez da Vercel prevista no D06.**

- _Motivo:_ um único provedor e um único Blueprint (`render.yaml`) descrevem toda a infraestrutura; rede,
  variáveis vinculadas (`fromService`/`fromDatabase`) e logs ficam no mesmo lugar; o proxy `/api` do Next deixa
  o cookie de sessão como primeira parte, sem CORS no navegador.
- _Alternativa descartada:_ Vercel para o web e Render para o resto.
- _Impacto:_ sem a CDN de borda da Vercel (páginas servidas a partir de Virginia); no plano gratuito, web e API
  dormem após 15 minutos sem tráfego e o primeiro acesso leva cerca de 1 minuto (o web mostra uma tela de
  carregamento enquanto a API acorda).

**Região `virginia`:** o Render oferece `oregon`, `ohio`, `virginia`, `frankfurt` e `singapore`. Virginia (costa
leste dos EUA) é a de menor latência para Recife.

## Limites do plano gratuito do Render (consultados em 01/12/2026)

- Web services dormem após 15 min sem tráfego; acordam em cerca de 1 min.
- Background Worker e Cron Job não existem no gratuito: por isso `RUN_WORKER_IN_API=true` (a API processa a fila).
  O bloco `emdia-worker` está pronto e comentado no `render.yaml` (plano starter).
- PostgreSQL gratuito: 1 GB, expira 30 dias após a criação e **não tem backup**. O RNF04 (backup diário, 30 dias)
  só é atendido em plano pago; ver seção de backups na versão final deste README.
- Key Value gratuito: 25 MB, sem persistência. A régua foi desenhada para não depender da fila (tarefa idempotente
  que relê o estado no banco).
- Serviços gratuitos não recebem tráfego da rede privada: `API_INTERNAL_URL` só vale com a API em plano pago.
