import type { Config } from 'tailwindcss';

/** Paleta do protótipo. Verde (#2F6A3C) só para "Quitada": verde significa resolvido. */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  // As classes do protótipo (globals.css) já definem a tipografia base; o preflight
  // do Tailwind alteraria margens e botões e afastaria o visual do protótipo.
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        c1: '#6B6054',
        c2: '#929487',
        c3: '#A1B0AB',
        c4: '#C3DAC3',
        c5: '#D5ECD4',
        ink: '#2E2A25',
        muted: '#6F6A63',
        line: '#E2DED8',
        fundo: '#F7F6F3',
        vermelho: '#A8432F',
        ambar: '#8A6212',
        verde: '#2F6A3C',
      },
      fontFamily: { sans: ['var(--font-inter)', 'Inter', 'system-ui', 'sans-serif'] },
    },
  },
};

export default config;
