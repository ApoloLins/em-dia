// Ambiente dos testes de integração: data de cálculo fixa (01/12/2026) e segredos de teste.
process.env.DEMO_MODE = 'true';
process.env.DEMO_TODAY = '2026-12-01';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'teste-jwt-secret-com-mais-de-16';
process.env.CONDOMINO_LINK_SECRET ??= 'teste-link-secret-com-mais-de-16';
process.env.DATABASE_URL ??= 'postgresql://emdia:emdia@localhost:5432/emdia?schema=public';
