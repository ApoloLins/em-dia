import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary'],
      // Definição de pronto do D07: cobertura mínima de 80% no motor de cálculo.
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
