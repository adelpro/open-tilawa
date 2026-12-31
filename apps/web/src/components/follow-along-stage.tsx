import { useEffect, useMemo, useState } from 'react';

import AhkamRuleKey from '@/components/ahkam-rule-key';
import QuranLine from '@/components/quran-line';
import type { HafsFont, WarshFont } from '@/hooks/use-persistence';
import { useLocale } from '@/hooks/use-locale';
import {
  ayahAt,
  buildAyahWordIntervals,
  loadSurahTimings,
  wordAt,
  type NormalizedSurahTimings,
} from '@/services/follow-along';
import {
  buildMushafLineWords,
  indexLines,
  lineAt,
  loadSurahLines,
  type QuranLineWord,
  type SurahLines,
} from '@/services/mushaf-lines';
import { loadSurah, type SurahData } from '@/services/quran-text';
import { ayahWordChars, ruleGroupsForWord, type TajweedGroup } from '@/services/quran-text/rules';
import type { Reciter } from '@/types';
import { audioRef } from '@/utils/audio-ref';
import { getFollowAlongAvailability } from '@/utils/follow-along-gate';

/** Per-face fit values matching open-tarteel's SCRIPTURE_FONT_METRICS. */
const FONT_METRICS: Readonly<Record<HafsFont | WarshFont, { maxFontSize: number; minFontSize: number }>> = {
  amiri: { maxFontSize: 20, minFontSize: 10 },
  digitalkhatt: { maxFontSize: 21, minFontSize: 10 },
  'kfgqpc-warsh': { maxFontSize: 21, minFontSize: 10 },
};

export default function FollowAlongStage({
  reciter,
  surahId,
  positionSec,
  enabled,
  showAhkam,
  hafsFont,
  warshFont,
  wordLeadMs,
}: {
  reciter: Reciter | undefined;
  surahId: number;
  positionSec: number;
  enabled: boolean;
  showAhkam: boolean;
  hafsFont: HafsFont;
  warshFont: WarshFont;
  wordLeadMs: number;
}) {
  const { t } = useLocale();
  const availability = getFollowAlongAvailability(reciter, enabled);
  const edition = availability.enabled ? availability.edition : null;
  const reciterId = reciter?.id;

  const [surahData, setSurahData] = useState<SurahData | null>(null);
  const [linesData, setLinesData] = useState<SurahLines | null>(null);
  const [timings, setTimings] = useState<NormalizedSurahTimings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [active, setActive] = useState<{
    ayah: number;
    stored: number | null;
    fallback: boolean;
  }>({ ayah: 1, stored: null, fallback: false });

  useEffect(() => {
    if (!edition || !reciterId) {
      setSurahData(null);
      setLinesData(null);
      setTimings(null);
      setLoadFailed(false);
      return;
    }

    const ctrl = new AbortController();
    setLoadFailed(false);
    setActive({ ayah: 1, stored: null, fallback: false });

    Promise.all([
      loadSurah(surahId, edition, { signal: ctrl.signal }),
      loadSurahLines(surahId, edition, { signal: ctrl.signal }),
      loadSurahTimings(reciterId, surahId, { signal: ctrl.signal }),
    ])
      .then(([surah, lines, timing]) => {
        if (ctrl.signal.aborted) return;
        if (!timing) {
          setLoadFailed(true);
          return;
        }
        setSurahData(surah);
        setLinesData(lines);
        setTimings(timing);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setLoadFailed(true);
      });

    return () => ctrl.abort();
  }, [edition, reciterId, surahId]);

  const repairedByAyah = useMemo(() => {
    const map = new Map<number, ReturnType<typeof buildAyahWordIntervals>>();
    if (!edition || !surahData || !timings) return map;

    for (const row of timings.ayahs) {
      const ayahData = surahData.ayahs[row.ayah - 1];
      if (!ayahData) continue;
      map.set(
        row.ayah,
        buildAyahWordIntervals({
          provider: timings.provider,
          edition,
          surah: surahId,
          ayah: row.ayah,
          wordCount: ayahData.w,
          basmalaWords: ayahData.b,
          rawWords: row.words,
        }),
      );
    }
    return map;
  }, [edition, surahData, timings, surahId]);

  // Smooth rAF clock reading audioRef.current.currentTime directly, holding the
  // last active word inside the same ayah during inter-word silence (open-tarteel).
  useEffect(() => {
    if (!edition || !surahData || !timings) return;

    let frame = 0;
    const tick = () => {
      const el = audioRef.current;
      const rawMs =
        el && Number.isFinite(el.currentTime) ? el.currentTime * 1000 : positionSec * 1000;
      const timeMs = Math.max(0, rawMs + wordLeadMs);
      const ayah = ayahAt(timings.ayahs, timeMs) ?? 1;
      const repaired = repairedByAyah.get(ayah);
      const fallback = repaired?.fallback ?? true;
      const stored = repaired && !fallback ? wordAt(repaired.words, timeMs) : null;

      setActive((current) => {
        const held = stored == null && current.ayah === ayah ? current.stored : stored;
        if (
          current.ayah === ayah &&
          current.stored === held &&
          current.fallback === fallback
        ) {
          return current;
        }
        return { ayah, stored: held, fallback };
      });

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [edition, surahData, timings, repairedByAyah, positionSec, wordLeadMs]);

  const lineIndex = useMemo(() => (linesData ? indexLines(linesData) : null), [linesData]);

  const view = useMemo(() => {
    if (!edition || !surahData || !timings) return null;

    const printed =
      lineIndex && !active.fallback
        ? (() => {
            const located = lineAt(lineIndex, surahData, active.ayah, active.stored);
            if (!located) return null;
            const words = buildMushafLineWords({
              line: located.line,
              index: lineIndex,
              surahData,
              active: { ayah: active.ayah, stored: active.stored },
              edition,
            });
            return words ? { words, singleLine: true } : null;
          })()
        : null;

    let words: QuranLineWord[];
    let singleLine: boolean;

    if (printed) {
      words = printed.words;
      singleLine = true;
    } else {
      const ayahData = surahData.ayahs[active.ayah - 1];
      if (!ayahData) return null;
      const ayahWords = ayahWordChars(ayahData, edition).filter((w) => w.storedIndex > ayahData.b);
      words = ayahWords.map((w) => ({
        id: `${active.ayah}-${w.storedIndex}`,
        chars: w.chars,
        state: active.fallback
          ? 'current'
          : active.stored == null
            ? 'upcoming'
            : w.storedIndex < active.stored
              ? 'spoken'
              : w.storedIndex === active.stored
                ? 'current'
                : 'upcoming',
      }));
      words.push({
        id: `m-${active.ayah}`,
        chars: [],
        markerNumber: active.ayah,
      });
      singleLine = false;
    }

    const activeWord = words.find((w) => w.state === 'current');
    const activeGroups = activeWord
      ? ruleGroupsForWord(activeWord.chars, edition)
      : new Set<TajweedGroup>();

    return {
      ayah: active.ayah,
      words,
      singleLine,
      activeGroups,
    };
  }, [edition, surahData, timings, lineIndex, active]);

  if (!enabled) return null;

  if (!availability.enabled) {
    const message =
      availability.reason === 'unsupported-riwaya'
        ? t.followAlong.unsupportedRiwaya
        : availability.reason === 'unsupported-tariq'
          ? t.followAlong.unsupportedTariq
          : t.followAlong.noTimings;
    return (
      <div className="follow-along-stage" role="status">
        <p className="text-center text-[0.875rem] leading-relaxed text-muted">{message}</p>
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="follow-along-stage" role="status">
        <p className="text-center text-[0.875rem] leading-relaxed text-muted">
          {t.followAlong.noTimings}
        </p>
      </div>
    );
  }

  if (!view) {
    return (
      <div className="follow-along-stage" aria-busy="true">
        <p className="text-[0.875rem] text-muted">{t.followAlong.loading}</p>
      </div>
    );
  }

  const font = availability.edition === 'warsh' ? warshFont : hafsFont;
  const metrics = FONT_METRICS[font];

  return (
    <div className="follow-along-stage" aria-live="polite">
      <QuranLine
        words={view.words}
        maxFontSize={metrics.maxFontSize}
        minFontSize={view.singleLine ? metrics.minFontSize : 16}
        singleLine={view.singleLine}
        showAhkam={showAhkam}
        scriptureFont={font}
        edition={availability.edition}
        ariaLabel={t.followAlong.lineLabel(view.ayah)}
      />
      {showAhkam ? (
        <AhkamRuleKey activeGroups={view.activeGroups} edition={availability.edition} />
      ) : null}
    </div>
  );
}
