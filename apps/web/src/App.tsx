import { useCallback, useEffect, useRef, useState } from 'react';

import AboutPage from './app/about-page';
import ExtensionPage from './app/extension-page';
import SeedPage from './app/seed-page';
import RecitersPage from './app/reciters-page';
import ReciterPage from './app/reciter-page';
import PlayerPage from './app/player-page';
import NotFoundPage from './app/not-found-page';
import TelemetryPrompt from './components/telemetry-prompt';
import PrivacyPage from './app/privacy-page';
import SettingsPage from './app/settings-page';
import AudioEngine from './components/audio-engine';
import ErrorBoundary from './components/error-boundary';
import NavSheet from './components/nav-sheet';
import TopBar from './components/top-bar';
import AccountSheet from './components/account/account-sheet';
import { useRoute } from './hooks/use-route';
import { BUILD_SOURCES, useReciters } from './hooks/use-reciters';
import { listQualitiesForSource, type QualityOption } from './services/sources';
import type { ReciterSourceId } from './types';
import {
  getDedupePolicy,
  getEnabledSources,
  getSourcePriority,
  moveSource,
  getSourceQualities,
  setDedupePolicy,
  type DedupePolicy,
  setSourceQuality,
  toggleSource,
} from './utils/source-preferences';

const TELEMETRY_ENABLED =
  (import.meta as { env?: Record<string, string> }).env?.VITE_TELEMETRY_ENABLED === 'true';
import { planDeepLink } from './utils/deep-link';
import { useMediaQuery } from './hooks/use-media-query';
import { useSheet } from './hooks/use-sheet';
import {
  isPlayerScreen,
  planLeaveOverlays,
  planOpenAccountPanel,
  planOpenPlayerSheet,
  routeIdentity,
  type SheetKind,
} from './utils/panel-coordinator';
import { useTheatre } from './hooks/use-theatre';
import { useSleepTimer } from './hooks/use-sleep-timer';
import { useLocale } from './hooks/use-locale';
import { useTheme } from './hooks/use-theme';
import { useAtom, useAtomValue, useSetAtom } from 'jotai';

import {
  followAlongAhkamAtom,
  followAlongAtom,
  hafsFontAtom,
  isPlayingAtom,
  rateAtom,
  visualiserAtom,
  warshFontAtom,
  wordLeadMsAtom,
} from './jotai/player';
import { normaliseVisualiser } from './utils/visualiser-models';
import { selectedReciterAtom, accountSheetOpenAtom } from './jotai/atom';
import { currentSurahIdAtom } from './jotai/player';
import { createTelemetry, deviceEvent, firstPlayEvent, type TelemetryEvent } from './utils/telemetry';
import {
  markDeviceDay,
  markFirstSeen,
  markListenDay,
  readDeviceDay,
  readFirstSeen,
  readListenDay,
  shouldReportDevice,
  utcDay,
} from './utils/device-day';
import { ageBucket, daysBetween } from './utils/device-age';
import { STORAGE_EVENT } from './utils/storage-keys';
import { setSharesPieces, sharesPieces } from './utils/seed-preference';
import { applySharing } from './utils/webtorrent-client';
import { APP_VERSION } from './constants/version';
import {
  consentEnabled,
  readConsent,
  shouldPrompt,
  writeConsent,
  type Consent,
} from './utils/telemetry-consent';
import { userSettingsAtom } from './jotai/gun';
import {
  hydrateSettings,
  loadState,
  patchSettings,
  resolveRemoteSettings,
  shouldPushLocalSettings,
  type HafsFont,
  type WarshFont,
} from './hooks/use-persistence';
import { useUserSync } from './hooks/use-user-sync';
import { useGlobalCounts } from './hooks/use-global-counts';
import { useTrackView } from './hooks/use-favorites';
import { useHydrateRecent, useRecentSync, useRecordRecent } from './hooks/use-recent';

/**
 * A top bar, one routed view, and the `<audio>` element that outlives all of
 * them — the reason playback keeps going when you leave the player for a page.
 */
export default function App() {
  const { route, navigate, params } = useRoute();
  const { reciters } = useReciters();
  const [menuOpen, setMenuOpen] = useState(false);
  const {
    sheet,
    pinned,
    togglePin,
    reciterScope,
    openSurahs,
    openReciters,
    openRecitersAt,
    openStream,
    openKeys,
    close,
  } = useSheet();
  const theatre = useTheatre();
  const setIsPlaying = useSetAtom(isPlayingAtom);

  /** The overlay belongs to the player screen; leaving it must not strand the chrome. */
  const playerRoute = route.name === 'home' || route.name === 'listen';
  useEffect(() => {
    if (!playerRoute) theatre.exit();
  }, [playerRoute, theatre.exit]);

  /**
   * A `/listen/<release>/<surah>` link opens that recitation, paused.
   *
   * Autoplay is blocked by the browser anyway, and a shared link that starts shouting
   * on load is a bad first impression. A stale name segment is a redirect to the
   * canonical one; a slug nobody knows is the not-found screen, not the player.
   */
  const [deepLinkMissing, setDeepLinkMissing] = useState(false);
  const setSelectedReciter = useSetAtom(selectedReciterAtom);
  const setSurahId = useSetAtom(currentSurahIdAtom);
  const appliedLink = useRef('');

  useEffect(() => {
    if (route.name !== 'listen') {
      setDeepLinkMissing(false);
      return;
    }
    if (reciters.length === 0) return;
    const plan = planDeepLink(route, reciters, appliedLink.current);
    if (plan.kind === 'skip') return;

    if (plan.kind === 'missing') {
      setDeepLinkMissing(true);
      return;
    }
    setDeepLinkMissing(false);

    // A redirect is not an application: writing the href here made the
    // canonical address look already honoured, so the reciter was never
    // selected after the move.
    if (plan.kind === 'moved') {
      navigate({ name: 'listen', release: route.release, surah: route.surah, surahName: '' }, 'replace');
      return;
    }

    appliedLink.current = plan.href;
    setSelectedReciter(plan.reciter);
    setSurahId(plan.surah);
    setIsPlaying(false);
  }, [route, reciters, navigate, setSelectedReciter, setSurahId, setIsPlaying]);
  const wide = useMediaQuery('(min-width: 1024px)');
  const pinnedBooted = useRef(false);
  useEffect(() => {
    if (pinnedBooted.current || !wide) return;
    pinnedBooted.current = true;
    if (pinned) openReciters();
  }, [wide, pinned, openReciters]);

  /**
   * The installed shortcut: `?view=favorites` opens the roster on the
   * listener's own list. Declared after the pinned boot so it wins on a wide
   * screen; the param stays in the URL, so closing the panel and reopening it
   * by hand is an ordinary visit.
   */
  useEffect(() => {
    if (params.get('view') === 'favorites') openRecitersAt('mine');
  }, [params, openRecitersAt]);

  const { locale, setLocale, adoptLocale } = useLocale();
  const {
    theme,
    setTheme,
    adoptTheme,
    palette,
    setPalette,
    adoptPalette,
    contrast,
    setContrast,
    adoptContrast,
  } = useTheme();
  const [rate, setRate] = useAtom(rateAtom);
  const [visualiser, setVisualiser] = useAtom(visualiserAtom);
  const [followAlong, setFollowAlong] = useAtom(followAlongAtom);
  const [followAlongAhkam, setFollowAlongAhkam] = useAtom(followAlongAhkamAtom);
  const [hafsFont, setHafsFont] = useAtom(hafsFontAtom);
  const [warshFont, setWarshFont] = useAtom(warshFontAtom);
  const [wordLeadMs, setWordLeadMs] = useAtom(wordLeadMsAtom);
  const [accountOpen, setAccountOpen] = useAtom(accountSheetOpenAtom);
  const [shares, setShares] = useState(() => sharesPieces());
  const [enabledSources, setEnabledSources] = useState<ReciterSourceId[]>(() =>
    getEnabledSources(BUILD_SOURCES),
  );
  const [sourceQualities, setSourceQualitiesState] = useState<Partial<Record<ReciterSourceId, string>>>(() =>
    getSourceQualities(),
  );
  const [dedupePolicy, setDedupePolicyState] = useState<DedupePolicy>(() => getDedupePolicy());
  const [sourceOrder, setSourceOrder] = useState<ReciterSourceId[]>(() => getSourcePriority(BUILD_SOURCES));
  const [providerQualities, setProviderQualities] = useState<Partial<Record<ReciterSourceId, QualityOption[]>>>({});

  useEffect(() => {
    let live = true;
    for (const id of enabledSources) {
      if (providerQualities[id]) continue;
      void listQualitiesForSource(id).then((options) => {
        if (!live || options.length === 0) return;
        setProviderQualities((prev) => ({ ...prev, [id]: options }));
      });
    }
    return () => {
      live = false;
    };
  }, [enabledSources, providerQualities]);

  const handleToggleSource = (id: ReciterSourceId) => {
    setEnabledSources(toggleSource(id, BUILD_SOURCES));
  };

  const handleSourceQuality = (id: ReciterSourceId, slug: string | null) => {
    setSourceQualitiesState(setSourceQuality(id, slug));
  };

  const handleDedupePolicy = (policy: DedupePolicy) => {
    setDedupePolicyState(setDedupePolicy(policy));
  };

  const handleMoveSource = (id: ReciterSourceId, delta: -1 | 1) => {
    setSourceOrder(moveSource(id, delta, BUILD_SOURCES));
    setEnabledSources(getEnabledSources(BUILD_SOURCES));
  };
  const remoteSettings = useAtomValue(userSettingsAtom);

  // One mount, one set of relay subscriptions and one device heartbeat. This
  // hook is not idempotent per caller: each call registers its own `.on()`
  // listeners, so a second call to read `updateSettings` doubled everything.
  const { updateSettings } = useUserSync();
  useGlobalCounts();
  useTrackView();
  useHydrateRecent();
  useRecordRecent();
  useRecentSync();

  const chooseVisualiser = (next: ReturnType<typeof normaliseVisualiser>) => {
    setVisualiser(next);
    patchSettings({ visualiser: next });
  };

  const chooseFollowAlong = (next: boolean) => {
    setFollowAlong(next);
    patchSettings({ followAlong: next });
  };
  const chooseFollowAlongAhkam = (next: boolean) => {
    setFollowAlongAhkam(next);
    patchSettings({ followAlongAhkam: next });
  };
  const chooseHafsFont = (next: HafsFont) => {
    setHafsFont(next);
    patchSettings({ hafsFont: next });
  };
  const chooseWarshFont = (next: WarshFont) => {
    setWarshFont(next);
    patchSettings({ warshFont: next });
  };
  const chooseWordLeadMs = (next: number) => {
    setWordLeadMs(next);
    patchSettings({ wordLeadMs: next });
  };
  /**
   * The consent gate. `heardSound` flips once, the first time playback actually starts —
   * asking before that is asking about something the listener has not experienced yet.
   */
  const [consent, setConsent] = useState<Consent>(() => readConsent());
  const [heardSound, setHeardSound] = useState(false);
  const playing = useAtomValue(isPlayingAtom);
  useEffect(() => {
    if (playing) setHeardSound(true);
  }, [playing]);

  const telemetry = useRef(
    createTelemetry({
      enabled: () => TELEMETRY_ENABLED && consentEnabled(readConsent()),
      send: async (batch) => {
        const base = (import.meta as { env?: Record<string, string> }).env?.VITE_TELEMETRY_URL;
        if (!base) return;
        await fetch(base, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(batch),
          keepalive: true,
        });
      },
    }),
  );

  /**
   * One "a device was here today" row per consenting device per day.
   *
   * Deliberately not tied to playback: the question the row answers is how many devices
   * open the app, and a device that only reads the catalogue still counts. The flag is
   * local and the event is empty of identity, so the server counts rows it cannot join.
   */
  useEffect(() => {
    if (!consentEnabled(consent)) return;
    const day = utcDay();
    if (!shouldReportDevice(readDeviceDay(), day)) return;
    // The first-open date stays local; the event carries only the range it falls
    // in, so the console can count returning devices without an identifier.
    const first = readFirstSeen();
    if (!first) markFirstSeen(day);
    const age = ageBucket(first ? daysBetween(first, day) : 0);
    markDeviceDay(day);
    telemetry.current.record(deviceEvent({ version: APP_VERSION, locale, age }));
  }, [consent, locale]);

  const answerConsent = (value: Consent) => {
    writeConsent(value);
    setConsent(value);
    if (!consentEnabled(value)) telemetry.current.stop();
  };

  /**
   * A tab can go away between two 30-second ticks. Flush what is queued before it
   * does; the sender's `keepalive` is what lets the request finish.
   */
  useEffect(() => {
    const flush = () => {
      void telemetry.current.flush();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  const reciter = useAtomValue(selectedReciterAtom);

  const chooseRate = (next: number) => {
    setRate(next);
    patchSettings({ rate: next });
  };

  /**
   * Sharing is this device's answer, so it is written to `tilawah:seed` and not
   * to settings — the ring must not carry a phone onto the desktop's choice.
   */
  const chooseShares = (allowed: boolean) => {
    setShares(allowed);
    setSharesPieces(allowed);
    applySharing(allowed);
  };

  const sleep = useSleepTimer(() => setIsPlaying(false));

  /**
   * Account settings land here, once per newer stamp. `hydrateSettings` writes
   * them to localStorage without dispatching the write-back event, and the
   * `adopt*` setters update the atoms without re-stamping — so receiving a
   * value can never bounce it back to the relay.
   */
  useEffect(() => {
    const local = loadState().settings;
    const applied = resolveRemoteSettings(local, remoteSettings);

    if (applied) {
      hydrateSettings(applied);
      if (applied.rate !== undefined) setRate(applied.rate);
      if (applied.visualiser) setVisualiser(applied.visualiser);
      if (applied.locale) adoptLocale(applied.locale);
      if (applied.theme) adoptTheme(applied.theme);
      if (applied.palette) adoptPalette(applied.palette);
      if (applied.contrast) adoptContrast(applied.contrast);
      if (applied.followAlong !== undefined) setFollowAlong(applied.followAlong);
      if (applied.followAlongAhkam !== undefined) setFollowAlongAhkam(applied.followAlongAhkam);
      if (applied.hafsFont) setHafsFont(applied.hafsFont);
      if (applied.warshFont) setWarshFont(applied.warshFont);
      if (applied.wordLeadMs !== undefined) setWordLeadMs(applied.wordLeadMs);
      return;
    }

    // The account is older (or silent) and this device has a newer choice —
    // send it up once, so a second device can adopt it.
    if (shouldPushLocalSettings(local, remoteSettings)) updateSettings(local);
  }, [
    remoteSettings,
    setRate,
    setVisualiser,
    setFollowAlong,
    setFollowAlongAhkam,
    setHafsFont,
    setWarshFont,
    setWordLeadMs,
    adoptLocale,
    adoptTheme,
    adoptPalette,
    adoptContrast,
    updateSettings,
  ]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail as Record<string, unknown>;
      if (detail && typeof detail === 'object') {
        updateSettings(detail as any);
      }
    };
    window.addEventListener(STORAGE_EVENT, handler);
    return () => window.removeEventListener(STORAGE_EVENT, handler);
  }, [updateSettings]);

  const playerScreen = isPlayerScreen(route, deepLinkMissing);
  const routeStateRef = useRef({ route, deepLinkMissing });
  routeStateRef.current = { route, deepLinkMissing };

  const routeKey = routeIdentity(route);
  const prevRouteKey = useRef(routeKey);
  useEffect(() => {
    if (prevRouteKey.current === routeKey) return;
    prevRouteKey.current = routeKey;
    setAccountOpen(false);
    setMenuOpen(false);
    if (!isPlayerScreen(routeStateRef.current.route, routeStateRef.current.deepLinkMissing)) {
      close();
    }
  }, [routeKey, setAccountOpen, close]);

  const openSheetKind = useCallback(
    (kind: SheetKind) => {
      const { route: currentRoute, deepLinkMissing: missing } = routeStateRef.current;
      const plan = planOpenPlayerSheet(kind, currentRoute, missing);
      setAccountOpen(plan.accountOpen);
      setMenuOpen(plan.menuOpen);
      const openers: Record<SheetKind, () => void> = {
        surahs: openSurahs,
        reciters: openReciters,
        stream: openStream,
        keys: openKeys,
      };
      openers[kind]();
      if (plan.navigateTo) navigate(plan.navigateTo);
    },
    [setAccountOpen, openSurahs, openReciters, openStream, openKeys, navigate],
  );

  const showSurahs = useCallback(() => openSheetKind('surahs'), [openSheetKind]);
  const showReciters = useCallback(() => openSheetKind('reciters'), [openSheetKind]);
  const showStream = useCallback(() => openSheetKind('stream'), [openSheetKind]);
  const showKeys = useCallback(() => openSheetKind('keys'), [openSheetKind]);

  const openAccount = useCallback(() => {
    const plan = planOpenAccountPanel();
    if (plan.sheet === null) close();
    setMenuOpen(plan.menuOpen);
    setAccountOpen(plan.accountOpen);
  }, [close, setAccountOpen]);

  const openMenu = useCallback(() => {
    setAccountOpen(false);
    close();
    setMenuOpen(true);
  }, [close, setAccountOpen]);

  const toggleMenu = useCallback(() => {
    if (menuOpen) setMenuOpen(false);
    else openMenu();
  }, [menuOpen, openMenu]);

  const clearOverlays = useCallback(() => {
    const plan = planLeaveOverlays(sheet, pinned);
    setAccountOpen(plan.accountOpen);
    setMenuOpen(plan.menuOpen);
    if (plan.sheet === null) close();
  }, [sheet, pinned, setAccountOpen, close]);

  const go = (next: Parameters<typeof navigate>[0]) => {
    clearOverlays();
    navigate(next);
  };

  /**
   * The not-found screen can be the answer to a `/listen` link, but the route is
   * still `listen`. The engine would keep the last surah's name in the tab while
   * the page says "not found", so it is handed the document the screen shows.
   */
  const engineRoute = deepLinkMissing && route.name === 'listen' ? { name: 'notFound' as const } : route;

  return (
    <ErrorBoundary>
      <div
        className="app-shell"
        data-panel={sheet || (accountOpen && playerScreen) ? 'open' : 'closed'}
        data-theatre={theatre.active ? 'on' : 'off'}
      >
        {theatre.active ? null : (
          <TopBar
            isHome={route.name === 'home'}
            menuOpen={menuOpen}
            onToggleMenu={toggleMenu}
            onOpenSurahs={showSurahs}
            onOpenReciters={showReciters}
            onOpenKeys={showKeys}
            onOpenAccount={openAccount}
            onNavigate={clearOverlays}
          />
        )}
        {route.name === 'reciters' ? (
          <RecitersPage />
        ) : route.name === 'reciter' ? (
          <ReciterPage slug={route.slug} />
        ) : route.name === 'about' ? (
          <AboutPage />
        ) : route.name === 'seed' ? (
          <SeedPage />
        ) : route.name === 'extension' ? (
          <ExtensionPage />
        ) : route.name === 'privacy' ? (
          <PrivacyPage />
        ) : route.name === 'notFound' || deepLinkMissing ? (
          <NotFoundPage onHome={() => go({ name: 'home' })} />
        ) : route.name === 'settings' ? (
          <SettingsPage
            theme={theme}
            onTheme={setTheme}
            palette={palette}
            onPalette={setPalette}
            contrast={contrast}
            onContrast={setContrast}
            locale={locale}
            onLocale={setLocale}
            rate={rate}
            onRate={chooseRate}
            visualiser={visualiser}
            onVisualiser={chooseVisualiser}
            sleepActive={sleep.active}
            sleepRemaining={sleep.remaining}
            onSleep={sleep.start}
            shares={shares}
            onShares={chooseShares}
            availableSources={sourceOrder}
            onMoveSource={handleMoveSource}
            enabledSources={enabledSources}
            onToggleSource={handleToggleSource}
            sourceQualities={sourceQualities}
            providerQualities={providerQualities}
            onSourceQuality={handleSourceQuality}
            dedupePolicy={dedupePolicy}
            onDedupePolicy={handleDedupePolicy}
            followAlong={followAlong}
            onFollowAlong={chooseFollowAlong}
            followAlongAhkam={followAlongAhkam}
            onFollowAlongAhkam={chooseFollowAlongAhkam}
            hafsFont={hafsFont}
            onHafsFont={chooseHafsFont}
            warshFont={warshFont}
            onWarshFont={chooseWarshFont}
            wordLeadMs={wordLeadMs}
            onWordLeadMs={chooseWordLeadMs}
          />
        ) : (
          <PlayerPage
            sheet={sheet}
            pinned={pinned}
            togglePin={togglePin}
            reciterScope={reciterScope}
            openSurahs={showSurahs}
            openReciters={showReciters}
            openStream={showStream}
            openKeys={showKeys}
            close={close}
            onOpenMenu={openMenu}
            route={route}
            theatre={theatre.active}
            onToggleTheatre={theatre.toggle}
            onExitTheatre={theatre.exit}
          />
        )}

        <NavSheet
          open={menuOpen}
          route={route}
          onClose={() => setMenuOpen(false)}
          onNavigate={go}
          onOpenAccount={openAccount}
        />
        <AccountSheet open={accountOpen} onClose={() => setAccountOpen(false)} />
        {TELEMETRY_ENABLED && shouldPrompt(consent, heardSound) && (
          <TelemetryPrompt
            onAccept={() => answerConsent('on')}
            onDecline={() => answerConsent('off')}
          />
        )}
      </div>
      {/* A new element per reciter class: once an element is routed through Web
          Audio it cannot be released, and a cross-origin host would play silent. */}
      {/* `p2p` while the reciter is still unknown, so boot does not remount the
          engine and abort the session open. */}
      <AudioEngine
        route={engineRoute}
        record={(event: TelemetryEvent) => {
          // The day's first play is announced before the play it announces: the
          // listener count must never be behind the plays that prove it happened.
          if (event.event === 'play' && consentEnabled(readConsent())) {
            const day = utcDay();
            if (shouldReportDevice(readListenDay(), day)) {
              markListenDay(day);
              telemetry.current.record(firstPlayEvent({ version: APP_VERSION, locale }));
            }
          }
          telemetry.current.record(event);
        }}
        key={reciter && !reciter.magnet && !reciter.torrentUrl ? 'http' : 'p2p'}
      />
    </ErrorBoundary>
  );
}
