/**
 * Встроенные темы: единый источник для сида (prisma/seed.ts) и автосева
 * при старте API (ThemesService.onModuleInit). Список только дополняется —
 * существующие записи в БД не перезаписываются и не удаляются.
 */
export interface BuiltinTheme {
  name: string;
  colors: {
    bg: string;
    panel: string;
    panel2: string;
    line: string;
    text: string;
    muted: string;
    neon: string;
    acid: string;
    magenta: string;
    danger: string;
  };
}

export const BUILTIN_THEMES: BuiltinTheme[] = [
  {
    name: 'NEON CORE',
    colors: {
      bg: '#05070d',
      panel: '#0b1120',
      panel2: '#101a2e',
      line: '#1d2b45',
      text: '#d7e6ff',
      muted: '#5f7aa8',
      neon: '#00f0ff',
      acid: '#b6ff00',
      magenta: '#ff2ec4',
      danger: '#ff3b5c',
    },
  },
  {
    name: 'SYNTHWAVE',
    colors: {
      bg: '#12071f',
      panel: '#1b0f2e',
      panel2: '#251640',
      line: '#3b2160',
      text: '#ffe6ff',
      muted: '#9d7bd0',
      neon: '#ff2ec4',
      acid: '#ffd166',
      magenta: '#7c4dff',
      danger: '#ff5470',
    },
  },
  {
    name: 'TOXIC GRID',
    colors: {
      bg: '#060b06',
      panel: '#0c170c',
      panel2: '#122412',
      line: '#1f3d1f',
      text: '#d8ffd8',
      muted: '#6fae6f',
      neon: '#b6ff00',
      acid: '#00ffb3',
      magenta: '#ff6b3b',
      danger: '#ff4444',
    },
  },
  {
    name: 'ICE PROTOCOL',
    colors: {
      bg: '#04080f',
      panel: '#0a1420',
      panel2: '#0f1f30',
      line: '#1c3550',
      text: '#dff3ff',
      muted: '#6b93b8',
      neon: '#4dd8ff',
      acid: '#7df9ff',
      magenta: '#b78cff',
      danger: '#ff6b6b',
    },
  },
  {
    // светлая тема в духе современных SaaS (Linear/Vercel/Stripe)
    name: 'SLATE LIGHT',
    colors: {
      bg: '#F8FAFC',
      panel: '#FFFFFF',
      panel2: '#F1F5F9',
      line: '#E2E8F0',
      text: '#0F172A',
      muted: '#64748B',
      neon: '#3258F0',
      acid: '#16A34A',
      magenta: '#6366F1',
      danger: '#DC2626',
    },
  },
];
