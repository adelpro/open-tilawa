import type { ReactNode } from 'react';

import Icon from '@/components/icons';
import Link from '@/components/link';
import ThemeSelect from '@/components/theme-select';
import {
  HAFS_FONTS,
  PLAYBACK_RATES,
  WARSH_FONTS,
  WORD_LEAD_OPTIONS,
  type HafsFont,
  type WarshFont,
} from '@/hooks/use-persistence';
import { useLocale } from '@/hooks/use-locale';
import type { Theme } from '@/hooks/use-theme';
import type { QualityOption } from '@/services/sources';
import type { ReciterSourceId } from '@/types';
import type { DedupePolicy } from '@/utils/source-preferences';
import type { Contrast } from '@/utils/contrast';
import { LOCALES, type Locale } from '@/i18n/messages';
import { cn } from '@/utils/cn';
import type { PaletteId } from '@/utils/palettes';
import { formatCountdown, SLEEP_OPTIONS } from '@/utils/sleep-timer';
import { type Visualiser, VISUALISERS } from '@/utils/visualiser-models';

const chip = 'min-h-8 shrink-0 rounded-full border px-3 py-1 text-[0.875rem] transition-colors';
const chipOn = 'border-ink bg-ink font-semibold text-invert';
const chipOff = 'border-line text-ink hover:border-ink/40';

function Group({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-line py-5 first:border-t-0 first:pt-0">
      <div className="mb-3 flex items-start gap-2">
        <span className="mt-1 text-muted">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-[1rem] font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-[0.875rem] leading-relaxed text-muted">{hint}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 ps-7">{children}</div>
    </section>
  );
}

/** Settings have their own route, so the menu stays a menu. */
export default function SettingsPage({
  theme,
  onTheme,
  palette,
  onPalette,
  contrast,
  onContrast,
  locale,
  onLocale,
  rate,
  onRate,
  visualiser,
  onVisualiser,
  sleepActive,
  sleepRemaining,
  onSleep,
  shares,
  onShares,
  availableSources,
  enabledSources,
  onToggleSource,
  sourceQualities,
  providerQualities,
  onSourceQuality,
  dedupePolicy,
  onDedupePolicy,
  onMoveSource,
  followAlong,
  onFollowAlong,
  followAlongAhkam,
  onFollowAlongAhkam,
  hafsFont,
  onHafsFont,
  warshFont,
  onWarshFont,
  wordLeadMs,
  onWordLeadMs,
}: {
  theme: Theme;
  onTheme: (theme: Theme) => void;
  palette: PaletteId;
  onPalette: (palette: PaletteId) => void;
  contrast: Contrast;
  onContrast: (contrast: Contrast) => void;
  locale: Locale;
  onLocale: (locale: Locale) => void;
  rate: number;
  onRate: (rate: number) => void;
  visualiser: Visualiser;
  onVisualiser: (visualiser: Visualiser) => void;
  sleepActive: boolean;
  sleepRemaining: number;
  onSleep: (minutes: number) => void;
  shares: boolean;
  onShares: (allowed: boolean) => void;
  availableSources: readonly ReciterSourceId[];
  enabledSources: readonly ReciterSourceId[];
  onToggleSource: (id: ReciterSourceId) => void;
  sourceQualities: Partial<Record<ReciterSourceId, string>>;
  providerQualities: Partial<Record<ReciterSourceId, QualityOption[]>>;
  onSourceQuality: (id: ReciterSourceId, slug: string | null) => void;
  dedupePolicy: DedupePolicy;
  onDedupePolicy: (policy: DedupePolicy) => void;
  onMoveSource: (id: ReciterSourceId, delta: -1 | 1) => void;
  followAlong: boolean;
  onFollowAlong: (enabled: boolean) => void;
  followAlongAhkam: boolean;
  onFollowAlongAhkam: (enabled: boolean) => void;
  hafsFont: HafsFont;
  onHafsFont: (font: HafsFont) => void;
  warshFont: WarshFont;
  onWarshFont: (font: WarshFont) => void;
  wordLeadMs: number;
  onWordLeadMs: (ms: number) => void;
}) {
  const { t } = useLocale();

  return (
    <main className="page-screen">
      <div className="w-full max-w-[520px] lg:max-w-[700px]">
        <Link
          to={{ name: 'home' }}
          className="inline-flex min-h-11 items-center gap-2 text-[0.875rem] text-muted transition-colors hover:text-ink"
        >
          <Icon name="back" className="text-muted" />
          {t.routes.listen}
        </Link>

        <h1 className="mt-4 text-[1.625rem] font-semibold leading-tight text-ink lg:text-[2rem]">
          {t.settings.pageTitle}
        </h1>

        <div className="mt-6">
          <Group
            icon={<Icon name="sun" size={20} />}
            title={t.settings.appearance}
            hint={t.settings.appearanceHint}
          >
            {(['light', 'dark'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onTheme(value)}
                aria-pressed={theme === value}
                className={cn(chip, theme === value ? chipOn : chipOff)}
              >
                {value === 'light' ? (
                  <span className="flex items-center gap-2">
                    <Icon name="sun" />
                    {t.settings.light}
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Icon name="moon" />
                    {t.settings.dark}
                  </span>
                )}
              </button>
            ))}
          </Group>

          <Group
            icon={<Icon name="palette" size={20} />}
            title={t.settings.theme}
            hint={t.settings.themeHint}
          >
            <ThemeSelect
              value={palette}
              mode={theme}
              onChange={onPalette}
              label={t.settings.theme}
            />
          </Group>

          <Group
            icon={<Icon name="contrast" size={20} />}
            title={t.settings.contrast}
            hint={t.settings.contrastHint}
          >
            {(['system', 'more', 'off'] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onContrast(value)}
                aria-pressed={contrast === value}
                className={cn(chip, contrast === value ? chipOn : chipOff)}
              >
                {value === 'system'
                  ? t.settings.contrastSystem
                  : value === 'more'
                    ? t.settings.contrastOn
                    : t.settings.contrastOff}
              </button>
            ))}
          </Group>

          <Group
            icon={<Icon name="globe" size={20} />}
            title={t.settings.language}
            hint={t.settings.languageHint}
          >
            {LOCALES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onLocale(value)}
                aria-pressed={locale === value}
                className={cn(chip, locale === value ? chipOn : chipOff)}
              >
                {value === 'ar' ? 'العربية' : 'English'}
              </button>
            ))}
          </Group>

          <Group
            icon={<Icon name="gauge" size={20} />}
            title={t.settings.speed}
            hint={t.settings.playbackHint}
          >
            {PLAYBACK_RATES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onRate(value)}
                aria-pressed={Math.abs(rate - value) < 0.001}
                className={cn(chip, Math.abs(rate - value) < 0.001 ? chipOn : chipOff)}
              >
                {Number(value.toFixed(2))}x
              </button>
            ))}
          </Group>

          <Group
            icon={<Icon name="sleep" size={20} />}
            title={t.settings.sleep}
            hint={`${t.settings.off} · ${t.settings.minutes(15)} · 30 · 60 · 90`}
          >
            {sleepActive && (
              <span className="tnum me-1 self-center text-[0.875rem] font-semibold text-ink">
                {formatCountdown(sleepRemaining)}
              </span>
            )}
            {SLEEP_OPTIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => onSleep(minutes)}
                aria-pressed={minutes === 0 ? !sleepActive : undefined}
                className={cn(chip, minutes === 0 && !sleepActive ? chipOn : chipOff)}
              >
                {minutes === 0 ? t.settings.off : t.settings.minutes(minutes)}
              </button>
            ))}
          </Group>

          <Group
            icon={<Icon name="waveform" size={20} />}
            title={t.settings.shape}
            hint={t.settings.shapeHint}
          >
            {VISUALISERS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => onVisualiser(value)}
                aria-pressed={visualiser === value}
                className={cn(chip, visualiser === value ? chipOn : chipOff)}
              >
                {t.shapes[value]}
              </button>
            ))}
          </Group>

          <Group
            icon={<Icon name="article" size={20} />}
            title={t.followAlong.title}
            hint={t.followAlong.hint}
          >
            {[true, false].map((value) => (
              <button
                key={String(value)}
                type="button"
                onClick={() => onFollowAlong(value)}
                aria-pressed={followAlong === value}
                className={cn(chip, followAlong === value ? chipOn : chipOff)}
              >
                {value ? t.followAlong.on : t.followAlong.off}
              </button>
            ))}
            <p className="w-full pt-1 text-[0.875rem] leading-relaxed text-muted">
              {t.followAlong.riwayaNote}
            </p>
            {followAlong ? (
              <div className="mt-3 flex w-full flex-col gap-4 border-t border-line/60 pt-4">
                <div>
                  <p className="text-[0.875rem] font-semibold text-ink">{t.followAlong.ahkam}</p>
                  <p className="mt-1 text-[0.875rem] text-muted">{t.followAlong.ahkamHint}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {[true, false].map((value) => (
                      <button
                        key={String(value)}
                        type="button"
                        onClick={() => onFollowAlongAhkam(value)}
                        aria-pressed={followAlongAhkam === value}
                        className={cn(chip, followAlongAhkam === value ? chipOn : chipOff)}
                      >
                        {value ? t.followAlong.on : t.followAlong.off}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[0.875rem] font-semibold text-ink">{t.followAlong.hafsFont}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {HAFS_FONTS.map((font) => (
                      <button
                        key={font}
                        type="button"
                        onClick={() => onHafsFont(font)}
                        aria-pressed={hafsFont === font}
                        className={cn(chip, hafsFont === font ? chipOn : chipOff)}
                      >
                        {font === 'digitalkhatt' ? t.followAlong.fontDigitalKhatt : t.followAlong.fontAmiri}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[0.875rem] font-semibold text-ink">{t.followAlong.warshFont}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {WARSH_FONTS.map((font) => (
                      <button
                        key={font}
                        type="button"
                        onClick={() => onWarshFont(font)}
                        aria-pressed={warshFont === font}
                        className={cn(chip, warshFont === font ? chipOn : chipOff)}
                      >
                        {font === 'kfgqpc-warsh' ? t.followAlong.fontWarsh : t.followAlong.fontAmiri}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[0.875rem] font-semibold text-ink">{t.followAlong.lead}</p>
                  <p className="mt-1 text-[0.875rem] text-muted">{t.followAlong.leadHint}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {WORD_LEAD_OPTIONS.map((ms) => (
                      <button
                        key={ms}
                        type="button"
                        onClick={() => onWordLeadMs(ms)}
                        aria-pressed={wordLeadMs === ms}
                        className={cn(chip, wordLeadMs === ms ? chipOn : chipOff)}
                      >
                        {t.followAlong.leadOption(ms)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </Group>

          <Group
            icon={<Icon name="server" size={20} />}
            title={t.settings.sources}
            hint={t.settings.sourcesHint}
          >
            <ol className="flex w-full flex-col gap-2">
              {availableSources.map((id, index) => {
                const active = enabledSources.includes(id);
                const locked = active && enabledSources.length <= 1;
                const label = id === 'fanar' ? t.settings.sourceFanar : t.settings.sourceMp3Quran;
                const last = index === availableSources.length - 1;
                return (
                  <li key={id} className="flex items-center gap-2">
                    <span className="tnum w-6 shrink-0 text-center text-[0.875rem] text-muted" aria-label={t.settings.priorityN(index + 1)}>
                      {index + 1}
                    </span>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() => onToggleSource(id)}
                      aria-pressed={active}
                      title={locked ? t.settings.lastSource : undefined}
                      className={cn(chip, 'flex-1', active ? chipOn : chipOff, locked && 'cursor-not-allowed opacity-70')}
                    >
                      {label}
                    </button>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => onMoveSource(id, -1)}
                      aria-label={`${t.settings.moveUp}: ${label}`}
                      className={cn(chip, chipOff, 'px-3', index === 0 && 'opacity-40')}
                    >
                      <Icon name="collapse" size={16} />
                    </button>
                    <button
                      type="button"
                      disabled={last}
                      onClick={() => onMoveSource(id, 1)}
                      aria-label={`${t.settings.moveDown}: ${label}`}
                      className={cn(chip, chipOff, 'px-3', last && 'opacity-40')}
                    >
                      <Icon name="expand" size={16} />
                    </button>
                  </li>
                );
              })}
            </ol>
          </Group>

          {availableSources.length > 1 ? (
            <Group
              icon={<Icon name="users" size={20} />}
              title={t.settings.dedupe}
              hint={t.settings.dedupeHint}
            >
              {(['merge', 'all', 'primary'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => onDedupePolicy(value)}
                  aria-pressed={dedupePolicy === value}
                  className={cn(chip, dedupePolicy === value ? chipOn : chipOff)}
                >
                  {value === 'merge'
                    ? t.settings.dedupeMerge
                    : value === 'all'
                      ? t.settings.dedupeAll
                      : t.settings.dedupePrimary}
                </button>
              ))}
            </Group>
          ) : null}

          {enabledSources.some((id) => (providerQualities[id]?.length ?? 0) > 0) ? (
            <Group
              icon={<Icon name="activity" size={20} />}
              title={t.settings.quality}
              hint={t.settings.qualityHint}
            >
              <div className="flex w-full flex-col gap-4">
                {enabledSources.map((id) => {
                  const options = providerQualities[id] ?? [];
                  if (options.length === 0) return null;
                  const selected = sourceQualities[id] ?? '';
                  const label = id === 'fanar' ? t.settings.sourceFanar : t.settings.sourceMp3Quran;
                  return (
                    <div key={id}>
                      <p className="text-[0.875rem] font-semibold text-ink">{label}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onSourceQuality(id, null)}
                          aria-pressed={!selected}
                          className={cn(chip, !selected ? chipOn : chipOff)}
                        >
                          {t.settings.qualityDefault}
                        </button>
                        {options.map((opt) => (
                          <button
                            key={opt.slug}
                            type="button"
                            onClick={() => onSourceQuality(id, opt.slug)}
                            aria-pressed={selected === opt.slug}
                            className={cn(chip, selected === opt.slug ? chipOn : chipOff)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Group>
          ) : null}

          <Group
            icon={<Icon name="upload" size={20} />}
            title={t.settings.share}
            hint={t.settings.shareHint}
          >
            {[true, false].map((value) => (
              <button
                key={String(value)}
                type="button"
                onClick={() => onShares(value)}
                aria-pressed={shares === value}
                className={cn(chip, shares === value ? chipOn : chipOff)}
              >
                {value ? t.settings.shareOn : t.settings.shareOff}
              </button>
            ))}
          </Group>
        </div>
      </div>
    </main>
  );
}
