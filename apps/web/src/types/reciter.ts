export type FollowAlongEdition = 'hafs' | 'warsh';

export type ReciterSourceId = 'fanar' | 'mp3quran';

export type RecitationStyle = 'murattal' | 'mujawwad' | 'muallim' | 'archival' | 'unknown';

export type FollowAlongInfo = {
  available: boolean;
  edition: FollowAlongEdition | null;
  provider: 'mp3quran' | 'itqan' | null;
  release: string | null;
  surahs: number;
  verified: boolean;
};

/**
 * A reciter as the player needs them: the catalogue row id (the key saved
 * positions use), the name to show, the magnet to announce, the reading, and
 * whether the release carries the whole book.
 *
 * There is no source badge and no fallback playlist here — the fallback is a
 * property of the running torrent (see `use-torrent`), not of the reciter.
 */
export type Reciter = {
  id: number;
  /** The name the Arabic screen shows: the catalogue's `nameAr`. */
  name: string;
  /**
   * The name the English screen shows, from the release's own latin name. Kept beside
   * the Arabic one instead of replacing it: sorting, search and the saved-position key
   * are Arabic-first, and only the rendered label changes with the language.
   */
  nameEn: string;
  magnet: string;
  /**
   * The torrent identity the site and the companion add-on share by number.
   * The player only plays; the companion recognises a release by this hash, so
   * it must survive every transform the roster goes through.
   */
  infohash: string;
  riwaya: string;
  complet: boolean;
  /**
   * The surahs the release carries, from the catalogue's import manifest.
   * Null means the catalogue does not know; the app then offers the whole book,
   * as it did before the column existed.
   */
  surahs: number[] | null;
  /**
   * Bytes the release weighs, from the catalogue; null when the row omits it.
   * The seed page states what a copy costs, so this travels with the roster.
   */
  sizeBytes: number | null;
  /**
   * The public face of the release, assigned by the catalogue and frozen there.
   * Empty when the catalogue has not assigned one yet — the row stays playable, it
   * simply has no `/listen/...` URL, because this app never derives a slug itself.
   */
  slug: string;
  /** Optional provider attribution and transmission chain (tariq). */
  publisherName?: string | null;
  contentLicense?: string | null;
  tariqCode?: string | null;
  style?: RecitationStyle | null;
  mediaBackupBase?: string | null;
  followAlong?: FollowAlongInfo | null;
  source?: ReciterSourceId | null;
  torrentUrl?: string | null;
  webSeedUrl?: string | null;
  webSeedGraceMs?: number | null;
  trackers?: string[] | null;
  sourceRef?: string | null;
  /**
   * Copies of the same recitation from lower-priority providers, in priority order.
   * The player falls over to the first one when this copy cannot be played.
   */
  alternates?: Reciter[];
};
