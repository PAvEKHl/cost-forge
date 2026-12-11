'use client';

import { useMotion } from '@/components/MotionProvider';
import { useI18n } from '@/lib/i18n';

/** Мини-переключатель в стиле сайта. */
export function FxSwitch({ on, onClick, title }: { on: boolean; onClick: () => void; title: string }) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-pressed={on}
      className="relative w-9 h-4 shrink-0 border transition-colors"
      style={{
        borderColor: on ? 'var(--neon)' : 'var(--line)',
        background: on ? 'color-mix(in srgb, var(--neon) 18%, transparent)' : 'transparent',
      }}
    >
      <span
        className="absolute top-[1px] w-3.5 h-3.5 transition-all duration-150"
        style={{
          left: on ? '20px' : '1px',
          background: on ? 'var(--neon)' : 'var(--muted)',
          boxShadow: on ? '0 0 8px var(--neon)' : 'none',
        }}
      />
    </button>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-1.5">
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[11px] text-text">{label}</div>
        {hint && <div className="font-mono text-[9px] text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  return (
    <div className={`py-1.5 ${disabled ? 'opacity-40 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between font-mono text-[11px] text-text">
        <span>{label}</span>
        <span className="text-neon">
          {value} {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full mt-1 accent-[var(--neon)]"
      />
    </div>
  );
}

/**
 * Общие контролы динамики: мастер-выключатель, эффекты и ползунки.
 * `advanced` — расширенный режим (страница настроек): добавляет глитч логотипа
 * и 3D-волну меню; в поповере «⚡» показываются только базовые контролы.
 */
export function MotionControls({ advanced = false }: { advanced?: boolean }) {
  const { cfg, update } = useMotion();
  const { t } = useI18n();
  const secUnit = t('motion.sec');
  const pxUnit = t('motion.px');
  const masterOff = !cfg.master;

  return (
    <div>
      <Row label={t('motion.master')}>
        <FxSwitch on={cfg.master} onClick={() => update({ master: !cfg.master })} title={t('motion.master')} />
      </Row>

      <div className="border-t border-line my-1" />

      <Row label={t('motion.wave')} hint={masterOff ? undefined : t('motion.waveHint')}>
        <FxSwitch on={cfg.wave} onClick={() => update({ wave: !cfg.wave })} title={t('motion.wave')} />
      </Row>
      <Row label={t('motion.rain')} hint={masterOff ? undefined : t('motion.rainHint')}>
        <FxSwitch on={cfg.rain} onClick={() => update({ rain: !cfg.rain })} title={t('motion.rain')} />
      </Row>
      {advanced && (
        <Row label={t('motion.nav3d')} hint={masterOff ? undefined : t('motion.nav3dHint')}>
          <FxSwitch on={cfg.nav3d} onClick={() => update({ nav3d: !cfg.nav3d })} title={t('motion.nav3d')} />
        </Row>
      )}
      {advanced && (
        <Row label={t('motion.glitch')} hint={masterOff ? undefined : t('motion.glitchHint')}>
          <FxSwitch on={cfg.glitch} onClick={() => update({ glitch: !cfg.glitch })} title={t('motion.glitch')} />
        </Row>
      )}
      <Row label={t('motion.pulse')} hint={masterOff ? undefined : t('motion.pulseHint')}>
        <FxSwitch on={cfg.pulse} onClick={() => update({ pulse: !cfg.pulse })} title={t('motion.pulse')} />
      </Row>

      <div className="border-t border-line my-1" />

      <Slider
        label={t('motion.amp')}
        value={cfg.amp}
        min={0}
        max={6}
        step={0.5}
        unit={pxUnit}
        disabled={masterOff || !cfg.wave}
        onChange={(v) => update({ amp: v })}
      />
      <Slider
        label={t('motion.intensity')}
        value={cfg.intensity}
        min={0}
        max={100}
        step={5}
        unit="%"
        disabled={masterOff}
        onChange={(v) => update({ intensity: v })}
      />

      {advanced && (
        <Row label={t('motion.grain')} hint={masterOff ? undefined : t('motion.grainHint')}>
          <FxSwitch on={cfg.grain} onClick={() => update({ grain: !cfg.grain })} title={t('motion.grain')} />
        </Row>
      )}
      {advanced && (
        <Row label={t('motion.trail')} hint={masterOff ? undefined : t('motion.trailHint')}>
          <FxSwitch on={cfg.trail} onClick={() => update({ trail: !cfg.trail })} title={t('motion.trail')} />
        </Row>
      )}
      {advanced && (
        <Row label={t('motion.shimmer')} hint={masterOff ? undefined : t('motion.shimmerHint')}>
          <FxSwitch on={cfg.shimmer} onClick={() => update({ shimmer: !cfg.shimmer })} title={t('motion.shimmer')} />
        </Row>
      )}
      {advanced && (
        <Row label={t('motion.ripple')} hint={masterOff ? undefined : t('motion.rippleHint')}>
          <FxSwitch on={cfg.ripple} onClick={() => update({ ripple: !cfg.ripple })} title={t('motion.ripple')} />
        </Row>
      )}

      {/* полоса-сканер — в самом конце продвинутых параметров, вместе со своим ползунком */}
      {advanced && (
        <>
          <div className="border-t border-line my-1" />
          <Row label={t('motion.scanline')} hint={masterOff ? undefined : t('motion.scanlineHint')}>
            <FxSwitch on={cfg.scanline} onClick={() => update({ scanline: !cfg.scanline })} title={t('motion.scanline')} />
          </Row>
          <Slider
            label={t('motion.speed')}
            value={cfg.bandSec}
            min={5}
            max={30}
            step={1}
            unit={secUnit}
            disabled={masterOff || !cfg.scanline}
            onChange={(v) => update({ bandSec: v })}
          />
        </>
      )}
    </div>
  );
}
