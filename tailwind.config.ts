import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '!./src/**/*.test.ts'],
  darkMode: ['class', '[data-tema="escuro"]'],
  theme: {
    screens: { sm: '641px', lg: '1025px', xl: '1440px' },
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        surface2: 'var(--surface-2)',
        borda: 'var(--borda)',
        texto: 'var(--texto)',
        fraco: 'var(--texto-fraco)',
        pos: 'var(--positivo-texto)',
        neg: 'var(--negativo-texto)',
        alerta: 'var(--alerta-texto)',
        acento: 'var(--acento)',
        'acento-texto': 'var(--acento-texto)',
        pessoal: 'var(--acento-pessoal)',
        operacional: 'var(--acento-operacional)',
      },
      borderRadius: { raio: 'var(--raio)' },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      minHeight: { toque: '44px' },
      minWidth: { toque: '44px' },
    },
  },
  plugins: [],
} satisfies Config;
