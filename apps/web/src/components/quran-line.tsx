import { useLayoutEffect, useRef } from 'react';

import type { HafsFont, WarshFont } from '@/hooks/use-persistence';
import type { QuranLineWord } from '@/services/mushaf-lines';
import { isAhkamGroup, ruleGroup, TAJWEED_COLORS } from '@/services/quran-text/rules';
import type { FollowAlongEdition } from '@/types';
import { cn } from '@/utils/cn';

function measureContentWidth(element: HTMLElement): number {
  const style = getComputedStyle(element);
  const gap = Number.parseFloat(style.columnGap) || 0;
  const children = Array.from(element.children) as HTMLElement[];
  if (children.length === 0) return 0;
  return children.reduce((total, child) => total + child.offsetWidth, 0) + gap * (children.length - 1);
}

function measureContentPadding(element: HTMLElement): number {
  const style = getComputedStyle(element);
  return (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
}

function fitFontSize(
  contentWidth: number,
  availableWidth: number,
  maxFontSize: number,
  minFontSize: number,
): number {
  if (contentWidth <= 0 || availableWidth <= 0 || contentWidth <= availableWidth) {
    return maxFontSize;
  }
  const scaled = (maxFontSize * availableWidth) / contentWidth;
  return Math.max(minFontSize, Math.floor(scaled * 2) / 2);
}

export default function QuranLine({
  words,
  maxFontSize = 24,
  minFontSize = 14,
  singleLine = false,
  context = false,
  showAhkam = true,
  scriptureFont = 'digitalkhatt',
  edition = 'hafs',
  className,
  ariaLabel,
}: {
  words: QuranLineWord[];
  maxFontSize?: number;
  minFontSize?: number;
  singleLine?: boolean;
  context?: boolean;
  showAhkam?: boolean;
  scriptureFont?: HafsFont | WarshFont;
  edition?: FollowAlongEdition;
  className?: string;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const apply = () => {
      element.style.fontSize = `${maxFontSize}px`;
      const available = element.clientWidth - measureContentPadding(element) - 2;
      const content = measureContentWidth(element);
      const size = fitFontSize(content, Math.max(0, available), maxFontSize, minFontSize);
      element.style.fontSize = `${size}px`;
    };

    apply();

    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) apply();
      });
    }

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        cancelled = true;
      };
    }

    const observer = new ResizeObserver(apply);
    observer.observe(element);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [words, maxFontSize, minFontSize, scriptureFont]);

  return (
    <div
      ref={ref}
      dir="rtl"
      lang="ar"
      data-single-line={singleLine ? 'true' : undefined}
      data-context={context ? 'true' : undefined}
      data-scripture-font={scriptureFont}
      className={cn('quran-line', className)}
      aria-label={ariaLabel}
    >
      {words.map((word) => (
        <span
          key={word.id}
          className="quran-word"
          data-state={word.state ?? 'upcoming'}
          data-marker={word.markerNumber != null ? 'true' : undefined}
          aria-current={word.state === 'current' ? 'true' : undefined}
        >
          {word.markerNumber != null ? (
            <span className="quran-marker" aria-hidden="true">
              ﴾{word.markerNumber}﴿
            </span>
          ) : (
            word.chars.map((char, index) => {
              if (!showAhkam) return <span key={index}>{char.ch}</span>;
              const group = ruleGroup(char.rule, edition);
              const marked = group && isAhkamGroup(group, edition) ? group : null;
              return (
                <span key={index} style={marked ? { color: TAJWEED_COLORS[marked] } : undefined}>
                  {char.ch}
                </span>
              );
            })
          )}
        </span>
      ))}
    </div>
  );
}
