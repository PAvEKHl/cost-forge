import type { MotionCfg } from '@/components/MotionProvider';

/** Шаблон настроек динамики: имя + полный конфиг. */
export interface MotionTemplate {
  id: string;
  name: string;
  builtIn?: boolean;
  cfg: MotionCfg;
}

export const TPL_KEY = 'costforge-motion-templates';

/** Встроенные шаблоны — засеиваются при первом открытии страницы настроек. */
export const BUILT_IN_TEMPLATES: MotionTemplate[] = [
  {
    id: 'builtin-cyber',
    name: 'Киберпанк',
    builtIn: true,
    cfg: { master: true, scanline: true, wave: true, glitch: true, pulse: true, nav3d: true, bandSec: 8, amp: 3, intensity: 100, grain: false, trail: false, shimmer: true, ripple: true, rain: false },
  },
  {
    id: 'builtin-calm',
    name: 'Спокойный',
    builtIn: true,
    cfg: { master: true, scanline: true, wave: false, glitch: false, pulse: true, nav3d: false, bandSec: 22, amp: 1, intensity: 50, grain: false, trail: false, shimmer: false, ripple: false, rain: false },
  },
  {
    id: 'builtin-minimal',
    name: 'Минимал',
    builtIn: true,
    cfg: { master: false, scanline: false, wave: false, glitch: false, pulse: false, nav3d: false, bandSec: 13, amp: 0, intensity: 0, grain: false, trail: false, shimmer: false, ripple: false, rain: false },
  },
];

export function loadTemplates(): MotionTemplate[] {
  if (typeof window === 'undefined') return BUILT_IN_TEMPLATES;
  try {
    const raw = localStorage.getItem(TPL_KEY);
    if (!raw) {
      localStorage.setItem(TPL_KEY, JSON.stringify(BUILT_IN_TEMPLATES));
      return BUILT_IN_TEMPLATES;
    }
    const parsed = JSON.parse(raw) as MotionTemplate[];
    return Array.isArray(parsed) ? parsed : BUILT_IN_TEMPLATES;
  } catch {
    return BUILT_IN_TEMPLATES;
  }
}

export function saveTemplates(list: MotionTemplate[]) {
  localStorage.setItem(TPL_KEY, JSON.stringify(list));
}

type Translate = (k: string, v?: Record<string, string | number>) => string;

/** Короткое описание конфига для подписи шаблона. */
export function describeCfg(cfg: MotionCfg, t: Translate): string {
  if (!cfg.master) return t('motion.tplDescOff');
  const parts: string[] = [];
  if (cfg.scanline) parts.push(`${t('motion.speed')} ${cfg.bandSec}${t('motion.sec')}`);
  if (cfg.wave) parts.push(`${t('motion.amp')} ${cfg.amp}${t('motion.px')}`);
  if (cfg.nav3d) parts.push(t('motion.nav3d'));
  if (cfg.glitch) parts.push(t('motion.glitch'));
  if (cfg.intensity < 100) parts.push(`${t('motion.intensity')} ${cfg.intensity}%`);
  return parts.join(' · ') || t('motion.tplDescOff');
}

export function sameCfg(a: MotionCfg, b: MotionCfg): boolean {
  return (
    a.master === b.master &&
    a.scanline === b.scanline &&
    a.wave === b.wave &&
    a.glitch === b.glitch &&
    a.pulse === b.pulse &&
    a.nav3d === b.nav3d &&
    a.bandSec === b.bandSec &&
    a.amp === b.amp &&
    a.intensity === b.intensity
  );
}
