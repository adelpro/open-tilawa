import { useAtom, useAtomValue, useSetAtom } from 'jotai';
import { useEffect, useRef, useState } from 'react';

import { usePlayerNav } from '@/hooks/use-player-nav';
import { flushPosition, getPosition, setPosition } from '@/hooks/use-persistence';
import useTorrent from '@/hooks/use-torrent';
import { selectedReciterAtom, webtorrentReadyAtom } from '@/jotai/atom';
import {
  currentSurahIdAtom,
  directFallbackAtom,
  durationAtom,
  isPlayingAtom,
  playbackModeAtom,
  positionAtom,
  rateAtom,
  torrentAtom,
  torrentErrorAtom,
  volumeAtom,
} from '@/jotai/player';
import { surahById } from '@/constants/surah';
import type { Parsed } from '@/routes';
import { documentTitle } from '@/utils/page-title';
import { useLocale } from '@/hooks/use-locale';
import { SURAH_NAMES_EN } from '@/i18n/surah-names-en';
import { reciterName } from '@/utils/reciter-name';
import { audioRef as sharedAudio } from '@/utils/audio-ref';
import { canSetElementVolume, ensureAnalyser, setOutputGain } from '@/utils/audio-analyser';
import { APP_VERSION } from '@/constants/version';
import { completeEvent, errorEvent, playEvent, type TelemetryEvent } from '@/utils/telemetry';
import { streamSourceFor } from '@/utils/stream-source';
import { notifyCompanion } from '@/utils/companion';
import type { DirectReason } from '@/utils/stream-source';
import {
  choosePlaybackSource,
  installWebSeedFetchSanitizer,
  resolveWebSeedBase,
  shouldRetryDirect,
  webSeedUrlForFile,
} from '@/utils/webseed';
import { sameRelease } from '@/utils/release';
import { surahIdOf } from '@/utils/surah-id';

/**
 * The only <audio> element in the app, mounted once next to the page.
 *
 * It owns nothing about *which* surah is selected — `currentSurahIdAtom` does —
 * and writes nothing except the stored position. Everything it publishes (the
 * element, the position, the duration) is read by the one screen above it.
 */

function getStreamURL(file: unknown): string | undefined {
  try {
    const candidate = file as { streamURL?: string } | null;
    return typeof candidate?.streamURL === 'string' ? candidate.streamURL : undefined;
  } catch {
    return undefined;
  }
}

/**
 * WebTorrent is a UMD bundle served from `public/`, not something Vite can
 * bundle. The URL is absolute so resolution never depends on the document's
 * base, and the classic-script fallback covers engines that refuse to parse a
 * UMD file as a module.
 */
async function loadWebTorrent(): Promise<void> {
  installWebSeedFetchSanitizer();
  if ((window as any).WebTorrent) return;
  const url = new URL(`${import.meta.env.BASE_URL}webtorrent.min.js`, window.location.origin).href;

  try {
    const mod: any = await import(/* @vite-ignore */ url);
    const ctor = mod?.default ?? mod;
    if (typeof ctor === 'function') {
      (window as any).WebTorrent = ctor;
      return;
    }
  } catch {
    // fall through to the script tag
  }

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('webtorrent bundle failed to load'));
    document.head.appendChild(script);
  });
}

export default function AudioEngine({
  route,
  record,
}: {
  route: Parsed;
  /** The consent gate lives above: this only reports, the caller decides. */
  record: (event: TelemetryEvent) => void;
}) {
  const { torrentInfo, error } = useTorrent();
  const setTorrent = useSetAtom(torrentAtom);
  const setDirectFallbackAtom = useSetAtom(directFallbackAtom);
  const setTorrentError = useSetAtom(torrentErrorAtom);
  const setWebtorrentReady = useSetAtom(webtorrentReadyAtom);

  const reciter = useAtomValue(selectedReciterAtom);
  const setSelectedReciter = useSetAtom(selectedReciterAtom);
  const surahId = useAtomValue(currentSurahIdAtom);
  const { t, locale } = useLocale();
  const rate = useAtomValue(rateAtom);
  const volume = useAtomValue(volumeAtom);
  /** Null until the first effect: the probe needs a document. */
  const volumeSettable = useRef<boolean | null>(null);
  const [lowBattery, setLowBattery] = useState(false);

  // Honour Save-Data / slow networks: fetch only what we must. On a metered or
  // data-saver connection we skip even metadata preloading.
  const connection = (navigator as any)?.connection;
  const saveData = Boolean(connection?.saveData);
  const slowNetwork = connection?.effectiveType === 'slow-2g' || connection?.effectiveType === '2g';
  const audioPreload: 'metadata' | 'none' = saveData || slowNetwork || lowBattery ? 'none' : 'metadata';
  const [isPlaying, setIsPlaying] = useAtom(isPlayingAtom);
  const setPositionAtom = useSetAtom(positionAtom);
  const setDuration = useSetAtom(durationAtom);
  const playbackMode = useAtomValue(playbackModeAtom);

  const { files, next, previous } = usePlayerNav();
  const audioRef = useRef<HTMLAudioElement>(null);
  const selectedFileRef = useRef<any>(null);
  const restoredForRef = useRef<number | null>(null);
  const lastSurahRef = useRef<number | undefined>(undefined);

  const fileCount = files.length;

  /**
   * The track of the *selected* reciter, read from the hook's live value.
   *
   * `usePlayerNav` reads a Jotai mirror that the audio engine fills one effect
   * later, so on a reciter swap it still holds the previous release for a render.
   * Building the source from it pointed the element at
   * `<old infohash>/<old folder>/<new surah>.mp3` — a path inside the torrent that
   * was just destroyed. The service worker answered 404, the element reported
   * MEDIA_ERR_SRC_NOT_SUPPORTED, and because `torrentInfo` is cleared during the
   * swap there was no `/media` URL to retry. The infohash is the identity that
   * cannot lie about which release is live.
   */
  const tracksCurrent = torrentInfo
    ? sameRelease(torrentInfo.magnetURI, reciter?.magnet || reciter?.infohash)
    : false;
  const liveTrack = tracksCurrent
    ? torrentInfo?.files.find((file, index) => surahIdOf(file, index) === surahId)
    : undefined;

  /**
   * The element was re-pointed at the node's own copy of this surah because the
   * service-worker stream failed. The torrent's web seed may not be active yet,
   * so this is stated, not inferred: the sound is coming over HTTP either way.
   */
  const [directReason, setDirectReason] = useState<DirectReason>('none');
  /** One direct retry per surah file; a second failure is the real error. */
  const retriedRef = useRef<string | null>(null);

  /**
   * What is feeding the sound right now, in the same words the sheet shows.
   *
   * The rescued state is the one worth counting: `direct` means the stream had
   * failed and the node's own copy kept the recitation playing.
   */
  const source = streamSourceFor({
    webSeed: torrentInfo?.webSeed,
    peers: torrentInfo?.peers,
    direct: directReason,
  });
  /** When play was asked for, so the first sound can be reported as a band. */
  const startedAtRef = useRef(0);
  /** The surah already counted, so a resume or a re-buffer is not a second play. */
  const recordedForRef = useRef<string | null>(null);
  /** One companion notice per reciter, not per surah: the held set is per reciter. */
  const companionForRef = useRef<string | null>(null);

  /** Mirror the torrent hook into atoms so the page can read it. */
  useEffect(() => {
    setTorrent(torrentInfo);
  }, [torrentInfo, setTorrent]);

  /** And the rescue flag, or the sheet keeps drawing the torrent it no longer uses. */
  useEffect(() => {
    setDirectFallbackAtom(directReason);
  }, [directReason, setDirectFallbackAtom]);

  useEffect(() => {
    setTorrentError(error);
  }, [error, setTorrentError]);

  /** Battery awareness: skip preloading on a dying battery (web.dev preload guidance). */
  useEffect(() => {
    const nav = navigator as any;
    if (typeof nav.getBattery !== 'function') return;
    let battery: any;
    const update = () => {
      if (!battery) return;
      setLowBattery(!battery.charging && battery.level < 0.15);
    };
    nav.getBattery().then((b: any) => {
      battery = b;
      update();
      b.addEventListener?.('levelchange', update);
      b.addEventListener?.('chargingchange', update);
    }).catch(() => {
      // ignore: battery API unavailable or denied
    });
    return () => {
      if (battery) {
        battery.removeEventListener?.('levelchange', update);
        battery.removeEventListener?.('chargingchange', update);
      }
    };
  }, []);

  /** Load WebTorrent from the static bundle once. */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadWebTorrent();
        if (!cancelled) setWebtorrentReady(true);
      } catch {
        if (cancelled) return;
        setWebtorrentReady(false);
        setTorrentError('تعذّر تحميل محرّك البث. تحقق من اتصالك ثم أعد المحاولة.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setTorrentError, setWebtorrentReady]);

  /** Swap the source when the surah — or the release behind it — changes. */
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // Park the outgoing surah under its own id before the source changes, or
    // "next" would record the new surah at the old surah's timestamp.
    const outgoing = lastSurahRef.current;
    if (reciter && outgoing && outgoing !== surahId && audio.currentTime > 0) {
      setPosition(reciter.id, outgoing, audio.currentTime);
      flushPosition();
    }
    lastSurahRef.current = surahId;

    audio.pause();
    try {
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // ignore
    }

    // A new source supersedes any earlier direct retry.
    setDirectReason('none');
    restoredForRef.current = null;

    // A reciter swap destroys the old torrent before the new one is ready. Until
    // the selected release has a file for this surah, the element stays empty:
    // keeping the old source would request a path inside the destroyed torrent,
    // and there is no direct URL to fall back to while `torrentInfo` is cleared.
    if (!liveTrack) {
      try {
        selectedFileRef.current?.deselect?.();
      } catch {
        // ignore
      }
      selectedFileRef.current = null;
      return;
    }

    const file = liveTrack.file;
    const streamURL = getStreamURL(file);
    const directURL = webSeedUrlForFile(
      resolveWebSeedBase(reciter?.webSeedUrl, window.location.origin),
      torrentInfo?.name,
      file,
    );
    const chosen = choosePlaybackSource({
      streaming: torrentInfo?.streaming !== false,
      streamURL,
      directURL,
    });

    // One surah in flight: the previous file stops competing for pieces.
    if (file !== selectedFileRef.current) {
      try {
        selectedFileRef.current?.deselect?.();
      } catch {
        // ignore
      }
      selectedFileRef.current = null;
    }

    if (!chosen) return;
    if (chosen.direct) {
      // No streaming server (in-app browsers): play the node's own file. This is
      // not a rescue — the stream never existed — so it is not counted as one.
      setDirectReason('nostream');
    } else {
      try {
        file?.select?.();
      } catch {
        // ignore
      }
      selectedFileRef.current = file;
    }
    audio.src = chosen.url;
    audio.load();
  }, [surahId, liveTrack, reciter, torrentInfo?.name, torrentInfo?.streaming]);

  /** Play / pause. Deliberately does not re-assign src. */
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      // Between a switch and the new torrent's metadata there is no file yet.
      // Keep the listener's intent: play() on an empty element rejects, which
      // would flip `isPlaying` off and the new selection would open paused.
      if (!liveTrack) return;
      // The graph needs a gesture; this is one. If it fails, audio still plays.
      ensureAnalyser(audio);
      startedAtRef.current = Date.now();
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'playing';
          // Re-publish metadata at play time: guarantees the OS has it even if
          // the surahId effect ran before the element was ready (Edge/Windows
          // sometimes drops an entry whose metadata arrived too early).
          const surah = surahById(surahId);
          const title = surah
            ? locale === 'ar'
              ? `سورة ${surah.name}`
              : SURAH_NAMES_EN[surah.id] ?? surah.name
            : t.player.surah(surahId);
          navigator.mediaSession.metadata = new MediaMetadata({
            title,
            artist: reciter ? reciterName(reciter, locale) : 'Tilawah',
            album: 'Tilawah',
            artwork: [
              { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            ],
          });
        } catch {
          // ignore
        }
      }
      // A new source interrupts a pending play(); that rejection is the switch,
      // not a pause. Flipping `isPlaying` off here is what left the next reciter
      // loaded and paused.
      audio.play().catch((error: DOMException) => {
        if (error?.name === 'AbortError') return;
        setIsPlaying(false);
      });
    } else {
      if ('mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'paused';
        } catch {
          // ignore
        }
      }
      audio.pause();
      persist();
      flushPosition();
    }
  }, [isPlaying, surahId, liveTrack, setIsPlaying]);

  useEffect(() => {
    if (volumeSettable.current === null) volumeSettable.current = canSetElementVolume();
    const audio = audioRef.current;
    if (audio) {
      // `muted` is the one half iOS honours; the gain below is the other.
      audio.muted = volume === 0;
      if (volumeSettable.current) audio.volume = volume;
    }
    setOutputGain(volumeSettable.current ? 1 : volume);
  }, [volume, surahId]);

  /** Speed survives a surah change; it is the listener's, not the track's. */
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.playbackRate = rate;
  }, [rate, surahId, fileCount]);

  /** Persist the position; the writer coalesces, so callers stay dumb. */
  const persist = () => {
    const audio = audioRef.current;
    if (!audio || !reciter || !surahId) return;
    setPosition(reciter.id, surahId, audio.currentTime);
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const audio = audioRef.current;
      if (!audio || audio.paused) return;
      persist();
    }, 5000);
    // The tab is going away: the debounced write must land now.
    const flush = () => {
      persist();
      flushPosition();
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('pagehide', flush);
    };
    // `persist` closes over reciter/surahId, which are the deps that matter.
  }, [reciter, surahId]);

  /** Publish the element for the scrubber, and clear it on unmount. */
  useEffect(() => {
    sharedAudio.current = audioRef.current;
    return () => {
      sharedAudio.current = null;
    };
  }, []);

  /** Release the in-flight file when the app goes away. */
  useEffect(
    () => () => {
      try {
        selectedFileRef.current?.deselect?.();
      } catch {
        // ignore
      }
      selectedFileRef.current = null;
    },
    [],
  );

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!Number.isNaN(audio.duration)) setDuration(audio.duration);
    if (!Number.isNaN(audio.currentTime)) setPositionAtom(audio.currentTime);

    // Keep the OS scrubber in sync with the real playhead.
    if ('mediaSession' in navigator && Number.isFinite(audio.duration) && audio.duration > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(Math.max(0, audio.currentTime), audio.duration),
        });
      } catch {
        // ignore unsupported browsers
      }
    }
  };

  const restorePosition = () => {
    const audio = audioRef.current;
    if (!audio || !reciter || !surahId) return;
    if (restoredForRef.current === surahId) return;
    restoredForRef.current = surahId;
    const stored = getPosition(reciter.id);
    if (stored && stored.surahId === surahId && stored.position > 3) {
      try {
        audio.currentTime = stored.position;
      } catch {
        // the source may not be seekable yet
      }
    }
  };

  /** Lock screen / notification controls. */
  useEffect(() => {
    if (!('mediaSession' in navigator) || !surahId) return;
    const surah = surahById(surahId);
    const surahTitle = surah
      ? locale === 'ar'
        ? `سورة ${surah.name}`
        : SURAH_NAMES_EN[surah.id] ?? surah.name
      : t.player.surah(surahId);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: surahTitle,
      artist: reciter ? reciterName(reciter, locale) : 'Tilawah',
      album: 'Tilawah',
      // The lock screen and the media notification use the square mark, not the
      // wide wordmark raster: at thumbnail size the wordmark is a smudge. List
      // every size we ship so the OS picks the crisp one for its surface.
      artwork: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });

    const seekBy = (delta: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const nextTime = Math.min(Math.max(0, audio.currentTime + delta), audio.duration || audio.currentTime + delta);
      try {
        audio.currentTime = nextTime;
      } catch {
        // source may not be seekable yet
      }
      setPositionAtom(nextTime);
      persist();
    };

    // Each handler is registered defensively: Edge/Windows may throw on an
    // action it does not support (e.g. 'seekto', 'stop'), and one failure must
    // not prevent the rest (play/pause/next/prev) from being wired.
    const tryHandle = (action: string, handler: ((d?: any) => void) | null) => {
      try {
        navigator.mediaSession.setActionHandler(action as any, handler as any);
      } catch {
        // unsupported action on this browser/OS — skip it
      }
    };
    tryHandle('play', () => setIsPlaying(true));
    tryHandle('pause', () => setIsPlaying(false));
    tryHandle('stop', () => {
      setIsPlaying(false);
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.currentTime = 0;
        } catch {
          // ignore
        }
        setPositionAtom(0);
      }
    });
    tryHandle('nexttrack', () => next());
    tryHandle('previoustrack', () => previous());
    tryHandle('seekbackward', (details) => {
      seekBy(-(details?.seekOffset ?? 10));
    });
    tryHandle('seekforward', (details) => {
      seekBy(details?.seekOffset ?? 10);
    });
    tryHandle('seekto', (details) => {
      if (details?.seekTime == null) return;
      const audio = audioRef.current;
      if (!audio) return;
      const target = details.seekTime;
      try {
        audio.currentTime = target;
      } catch {
        // ignore
      }
      setPositionAtom(target);
      persist();
    });

    // Publish the real duration/position so the OS scrubber is live, not dead.
    try {
      const audio = audioRef.current;
      if (audio && Number.isFinite(audio.duration)) {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, audio.duration),
        });
      }
    } catch {
      // setPositionState is optional; ignore unsupported browsers
    }

    return () => {
      for (const action of ['play', 'pause', 'stop', 'nexttrack', 'previoustrack', 'seekbackward', 'seekforward', 'seekto']) {
        try {
          navigator.mediaSession.setActionHandler(action as any, null);
        } catch {
          // ignore
        }
      }
    };
  }, [surahId, reciter, next, previous, setIsPlaying, locale, t]);

  /** Windows (Store-packaged PWA only): UWP System Media Transport Controls.
   *  `window.Windows` exists only in an MSIX/Store build, so this is inert for a
   *  web-installed PWA (Edge bridges MediaSession to SMTC there instead). Kept
   *  behind the guard so a Store build gets guaranteed background playback +
   *  lock-screen controls per the Microsoft guidance. */
  useEffect(() => {
    const w = window as any;
    if (typeof w.Windows === 'undefined') return;
    try {
      const smtc = w.Windows.Media.SystemMediaTransportControls.getForCurrentView();
      smtc.isPlayEnabled = true;
      smtc.isPauseEnabled = true;
      smtc.isStopEnabled = true;
      smtc.isNextEnabled = true;
      smtc.isPreviousEnabled = true;
      smtc.playbackStatus = w.Windows.Media.MediaPlaybackStatus.closed;

      const onButton = (args: any) => {
        const btn = w.Windows.Media.SystemMediaTransportControlsButton;
        if (args.button === btn.play) setIsPlaying(true);
        else if (args.button === btn.pause) setIsPlaying(false);
        else if (args.button === btn.stop) {
          setIsPlaying(false);
          const a = audioRef.current;
          if (a) {
            try { a.currentTime = 0; } catch { /* ignore */ }
            setPositionAtom(0);
          }
        } else if (args.button === btn.next) next();
        else if (args.button === btn.previous) previous();
      };
      smtc.addEventListener('buttonpressed', onButton);

      // Push metadata to the Windows flyout whenever the track changes.
      const pushMeta = () => {
        if (!surahId) return;
        const surah = surahById(surahId);
        const title = surah
          ? locale === 'ar'
            ? `سورة ${surah.name}`
            : SURAH_NAMES_EN[surah.id] ?? surah.name
          : t.player.surah(surahId);
        try {
          const updater = smtc.displayUpdater;
          updater.type = w.Windows.Media.MediaPlaybackType.music;
          updater.musicProperties.title = title;
          updater.musicProperties.artist = reciter ? reciterName(reciter, locale) : 'Tilawah';
          updater.thumbnail = w.Windows.Storage.Streams.RandomAccessStreamReference.createFromUri(
            new w.Windows.Foundation.Uri(`${window.location.origin}/icons/icon-512.png`),
          );
          updater.update();
        } catch {
          // ignore
        }
      };
      pushMeta();

      return () => {
        try {
          smtc.removeEventListener('buttonpressed', onButton);
        } catch {
          // ignore
        }
      };
    } catch {
      // UWP API unavailable — fall back to MediaSession (already wired above)
    }
  }, [surahId, reciter, locale, t, setIsPlaying, next, previous]);

  /** The tab title is the one place a listener sees the surah while elsewhere. A page
   *  that is not the player keeps its own title, so the name a crawler read in the
   *  prerendered HTML is the name the hydrated tab keeps. */
  useEffect(() => {
    // A reciter page names itself: the name comes from the catalogue, so the page owns
    // the title and the player must not overwrite it with the surah it happens to hold.
    if (route.name === 'reciter') return;
    const surah = surahById(surahId);
    const name = surah ? (locale === 'ar' ? surah.name : SURAH_NAMES_EN[surah.id] ?? surah.name) : '';
    document.title = documentTitle(route, t, name);
  }, [route, surahId, locale, t]);

  return (
    <audio
      ref={audioRef}
      onTimeUpdate={handleTimeUpdate}
      onDurationChange={handleTimeUpdate}
      onLoadedMetadata={restorePosition}
      // captureStream() has no audio track until the element is actually
      // rendering, so the analyser is attached once playback starts as well as
      // before it.
      onPlaying={(event) => {
        ensureAnalyser(event.currentTarget);
        if (!reciter || typeof surahId !== 'number') return;
        // The companion follows what this person listens to. One fire-and-forget
        // notice per reciter — a surah change is the same listen — and the page
        // feels nothing when no extension is installed to hear it.
        if (reciter.infohash && companionForRef.current !== reciter.infohash) {
          companionForRef.current = reciter.infohash;
          notifyCompanion({
            infohash: reciter.infohash,
            slug: reciter.slug || reciter.nameEn,
            // This site's `name` is the Arabic name and `nameEn` the Latin one;
            // the companion's message expects the opposite pairing.
            name: reciter.nameEn,
            nameAr: reciter.name,
          });
        }
        // One play per surah: a resume, a seek or a re-buffer is the same play.
        const key = `${reciter.id}:${surahId}`;
        if (recordedForRef.current === key) return;
        recordedForRef.current = key;
        const play = playEvent({
          reciter: reciter.slug || reciter.name,
          surah: surahId,
          source,
          version: APP_VERSION,
          locale,
          msToPlay: startedAtRef.current ? Date.now() - startedAtRef.current : undefined,
        });
        record(play);
      }}
      onSeeked={() => {
        persist();
        flushPosition();
      }}
      onEnded={() => {
        // The end of the selection is the only place that can answer "do they finish".
        // One per play: the ref that stopped a second `play` for the same surah stops a
        // second `complete` too, and clearing it makes a deliberate replay count as the
        // new play it is.
        if (
          reciter &&
          typeof surahId === 'number' &&
          recordedForRef.current === `${reciter.id}:${surahId}`
        ) {
          record(
            completeEvent({
              reciter: reciter.slug || reciter.name,
              surah: surahId,
              source,
              version: APP_VERSION,
              locale,
            }),
          );
          recordedForRef.current = null;
        }

        // Repeat one is about the end of a file, not a lock on the transport:
        // Next and Previous still move, and a manual pick of another surah
        // replaces it. Clearing the play ref above is what makes the replay
        // count as the new play it is.
        if (playbackMode === 'repeat-one') {
          const audio = audioRef.current;
          if (audio) {
            audio.currentTime = 0;
            setPositionAtom(0);
            void audio.play();
          }
          return;
        }

        next();
      }}
      onError={(event) => {
        const audio = event.currentTarget;

        // A failure from a selection the listener has already left is not a
        // playback failure: the element was cleared or re-pointed, and the old
        // torrent is destroyed. Only the live selection owns this element, so
        // only it can produce a real error.
        if (!liveTrack) return;

        const code = audio.error?.code;
        const file = liveTrack.file;
        if (!file) return;
        const direct = webSeedUrlForFile(
          resolveWebSeedBase(reciter?.webSeedUrl, window.location.origin),
          torrentInfo?.name,
          file,
        );
        const retryKey = `${surahId}:${file.name ?? ''}`;

        // The service-worker stream is the fast path, not the only one: when the
        // element refuses it outright, the node still has the same file over
        // HTTP. One retry per surah, and only for a source-level failure.
        if (
          directReason === 'none' &&
          direct &&
          shouldRetryDirect({ code, alreadyTried: retriedRef.current === retryKey })
        ) {
          retriedRef.current = retryKey;
          // The stored position belongs to the new load, not the failed one.
          restoredForRef.current = null;
          audio.src = direct;
          audio.load();
          setDirectReason('afterDrop');
          if (isPlaying) {
            audio.play().catch((error: DOMException) => {
              if (error?.name === 'AbortError') return;
              setIsPlaying(false);
            });
          }
          return;
        }

        // Both paths of this copy failed: hand the surah to the next provider
        // that offers the same recitation, if the roster kept one.
        const [next, ...rest] = reciter?.alternates ?? [];
        if (reciter && next) {
          restoredForRef.current = null;
          retriedRef.current = null;
          setDirectReason('none');
          setSelectedReciter({ ...next, alternates: rest });
          return;
        }

        console.error('Audio playback error');
        if (!reciter || typeof surahId !== 'number') return;
        record(
          errorEvent({
            reciter: reciter.slug || reciter.name,
            surah: surahId,
            source,
            version: APP_VERSION,
            locale,
            code,
          }),
        );
      }}
      className="hidden"
      preload={audioPreload}
    />
  );
}
