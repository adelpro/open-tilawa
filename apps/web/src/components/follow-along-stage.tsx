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
  type SurahLines,
} from '@/services/mushaf-lines';
import { loadSurah, type SurahData } from '@/services/quran-text';
import { ruleGroupsForWord, type TajweedGroup } from '@/services/quran-text/rules';
import type { Reciter } from '@/types';
import { getFollowAlongAvailability } from '@/utils/follow-along-gate';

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

  const lineIndex = useMemo(() => (linesData ? indexLines(linesData) : null), [linesData]);

  const timeMs = Math.max(0, positionSec * 1000 + wordLeadMs);

  const view = useMemo(() => {
    if (!edition || !surahData || !lineIndex || !timings) return null;
    const activeAyah = ayahAt(timings.ayahs, timeMs) ?? 1;
    const ayahData = surahData.ayahs[activeAyah - 1];
    if (!ayahData) return null;

    const ayahTiming = timings.ayahs.find((row) => row.ayah === activeAyah);
    const repaired = ayahTiming
      ? buildAyahWordIntervals({
          provider: timings.provider,
          edition,
          surah: surahId,
          ayah: activeAyah,
          wordCount: ayahData.w,
          basmalaWords: ayahData.b,
          rawWords: ayahTiming.words,
        })
      : null;

    const activeStored = repaired && !repaired.fallback ? wordAt(repaired.words, timeMs) : null;
    const located = lineAt(lineIndex, surahData, activeAyah, activeStored);
    if (!located) return null;

    const words = buildMushafLineWords({
      line: located.line,
      index: lineIndex,
      surahData,
      active: { ayah: activeAyah, stored: activeStored },
      edition,
    });
    if (!words) return null;

    const activeWord = words.find((w) => w.state === 'current');
    const activeGroups = activeWord
      ? ruleGroupsForWord(activeWord.chars, edition)
      : new Set<TajweedGroup>();

    const nextLine = lineIndex.lines[located.lineIndex + 1];
    const nextWords = nextLine
      ? buildMushafLineWords({
          line: nextLine,
          index: lineIndex,
          surahData,
          active: {
            ayah: nextLine.words.find(([, ord]) => ord > 0)?.[0] ?? activeAyah,
            stored: null,
          },
          edition,
        })
      : null;

    return {
      page: located.line.page,
      ayah: activeAyah,
      words,
      nextWords,
      activeGroups,
    };
  }, [edition, surahData, lineIndex, timings, surahId, timeMs]);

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
        <p className="text-[0.875rem] leading-relaxed text-muted text-center">{message}</p>
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="follow-along-stage" role="status">
        <p className="text-[0.875rem] leading-relaxed text-muted text-center">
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

  return (
    <div className="follow-along-stage" aria-live="polite">
      <QuranLine
        words={view.words}
        singleLine
        showAhkam={showAhkam}
        scriptureFont={font}
        edition={availability.edition}
        ariaLabel={t.followAlong.lineLabel(view.ayah)}
      />
      {view.nextWords ? (
        <QuranLine
          words={view.nextWords}
          singleLine
          context
          showAhkam={false}
          maxFontSize={19}
          minFontSize={13}
          scriptureFont={font}
          edition={availability.edition}
        />
      ) : null}
      {showAhkam ? (
        <AhkamRuleKey activeGroups={view.activeGroups} edition={availability.edition} />
      ) : null}
      <p className="tnum text-[0.75rem] text-muted">
        {t.followAlong.caption(view.page, view.ayah)}
      </p>
    </div>
  );
}
