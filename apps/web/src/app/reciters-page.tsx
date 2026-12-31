import { useSetAtom } from 'jotai';

import Icon, { Spinner } from '@/components/icons';
import Link from '@/components/link';
import { loadState, saveState } from '@/hooks/use-persistence';
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll';
import { useLocale } from '@/hooks/use-locale';
import { useReciterPages } from '@/hooks/use-reciters';
import { navigate } from '@/hooks/use-route';
import { isPlayingAtom } from '@/jotai/player';
import type { Reciter } from '@/types';
import { riwayaLabel } from '@/utils/riwaya';
import { reciterSupportsFollowAlong } from '@/utils/follow-along-gate';
import { reciterName } from '@/utils/reciter-name';

/**
 * The roster as a page, for the listener who arrives without a reciter in mind.
 *
 * `/reciters` is the one hub with a screen behind it: the catalogue is the whole
 * roster, read alphabetically, and each row is an action — pick this release and go back to
 * the player. The panel behind the title chevrons stays the quick way to switch while
 * listening; this is the way to browse before anything is playing.
 *
 * The prerender writes the same list into the page's HTML, so the names are readable
 * without running the app and the page is worth a sitemap row.
 */
export default function RecitersPage() {
  const { t, locale } = useLocale();
  const { reciters, error, loadMore, loading, hasMore } = useReciterPages();
  // A browsing list arrives a page at a time: the end of the list is the cue, and
  // the same hook drives the sheet's long roster. A page is never fetched while
  // the previous one is in flight.
  const sentinel = useInfiniteScroll({
    enabled: hasMore && !loading,
    onLoadMore: loadMore,
  });
  const setIsPlaying = useSetAtom(isPlayingAtom);
  const copy = t.recitersPage;

  /**
   * The player boots from storage, not from an atom: it is unmounted while this page is
   * up, and its mount effect reads `reciterId` to decide what to restore. Setting the
   * atom here would be overwritten a frame later — writing the id is what makes the
   * choice survive the navigation.
   */
  const pick = (reciter: Reciter): void => {
    saveState({ ...loadState(), reciterId: reciter.id });
    setIsPlaying(false);
    navigate({ name: 'home' });
  };

  return (
    <main className="page-screen">
      <div className="w-full max-w-[520px] lg:max-w-[700px]">
        <h1 className="text-[1.625rem] font-semibold leading-tight text-ink lg:text-[2rem]">
          {copy.title}
        </h1>

        <p className="mt-6 text-[1rem] leading-relaxed text-ink">{copy.lede}</p>

        {error && reciters.length === 0 ? (
          <p className="mt-8 text-[1rem] leading-relaxed text-muted">{t.sheets.recitersError}</p>
        ) : (
          <ul className="mt-8 divide-y divide-line/60 border-y border-line/60">
            {reciters.map((reciter) => {
              const row = (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[1rem] text-ink">{reciterName(reciter, locale)}</span>
                    <span className="mt-1 block text-[0.75rem] text-muted">
                      {reciter.complet ? t.sheets.complete : t.sheets.partial}
                      {reciterSupportsFollowAlong(reciter) ? ` · ${t.followAlong.badge}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-line px-2 py-1 text-[0.75rem] text-ink">
                    {riwayaLabel(reciter.riwaya)}
                  </span>
                  <Icon name="forward" size={16} className="icon-dir text-muted" />
                </>
              );

              // The roster is a directory: a published reciter has a page of his 114
              // surahs, and that page is where a listener chooses one. A row with no slug
              // has no page, so it stays the old "pick and go to the player" button.
              return (
                <li key={reciter.id}>
                  {reciter.slug ? (
                    <Link
                      to={{ name: 'reciter', slug: reciter.slug }}
                      className="press flex min-h-14 w-full items-center gap-3 py-3 text-start transition-colors hover:text-ink"
                    >
                      {row}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => pick(reciter)}
                      className="press flex min-h-14 w-full items-center gap-3 py-3 text-start transition-colors hover:text-ink"
                    >
                      {row}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {hasMore && !error ? (
          <div
            ref={sentinel}
            className="flex items-center justify-center gap-2 py-4 text-[0.875rem] text-muted"
          >
            {loading ? (
              <>
                <Spinner size={16} />
                <span>{t.sheets.loadingReciters}</span>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </main>
  );
}
