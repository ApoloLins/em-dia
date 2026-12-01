# Em Dia

Cobrança condominial organizada, do vencimento à quitação. Projeto da N2 de Análise e Projeto de Sistemas
(Apolo Lins Mendes). A documentação (D01 a D07) e o protótipo navegável estão em [`docs/`](docs/).

> README em construção: esta é a versão da Fase 0. A versão final (Fase 4) traz o passo a passo completo de
> publicação, os resultados de carga (k6) e o mapa de rastreabilidade RF → módulo → tela → teste.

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
