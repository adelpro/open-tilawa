import type { ReactElement } from 'react';
import {
  Article,
  BookOpen,
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  Check,
  CircleHalf,
  CornersIn,
  CornersOut,
  DownloadSimple,
  DotsThreeVertical,
  File,
  FloppyDisk,
  Gauge,
  GearSix,
  GlobeHemisphereWest,
  HardDrives,
  Headphones,
  Heart,
  House,
  Info,
  Key,
  LinkSimple,
  MagnifyingGlass,
  Microphone,
  Moon,
  MoonStars,
  Palette,
  Pause,
  PencilSimple,
  Play,
  Pulse,
  PushPin,
  ShieldCheck,
  Shuffle,
  SpeakerHigh,
  SpeakerSlash,
  Sun,
  UploadSimple,
  PuzzlePiece,
  User,
  Users,
  Waveform,
  WifiHigh,
  X,
} from '@phosphor-icons/react';
import type { Icon as PhosphorGlyph } from '@phosphor-icons/react';

import { cn } from '@/utils/cn';

/**
 * The icon set: Phosphor, mapped through one name.
 *
 * Call sites say `<Icon name="heart" />` and never import the library, so the
 * name is the app's vocabulary ("the favourite", "the list") and the glyph is a
 * design decision made here, once.
 *
 * Three sizes, no more: 16 with text, 20 for a standalone control, 24 for a
 * card or a section head. `regular` is the only weight; `fill` is a *state*
 * (a favourite, the active tab), never an optical choice — bold at 18px is
 * twice the stroke of regular at 16 and that mismatch is what made two glyph
 * systems look like two apps.
 *
 * Phosphor renders a bare <svg> with no role and no aria, so every icon is
 * hidden here: the label, the field name or the button's aria-label is the
 * accessible name, and an icon that repeats it makes a screen reader say it
 * twice.
 *
 * `wifi-waiting` is the one glyph Phosphor cannot supply: its arcs answer one
 * after another while no peer is seeding, and the animation is CSS (`.wifi-arc`
 * in globals.css) so the global reduced-motion rule can switch it off. It is
 * drawn on the same 1/16 optical stroke as Phosphor regular, so it sits beside
 * the rest without a seam.
 */
export type IconName =
  | 'puzzle'
  | 'back'
  | 'forward'
  | 'collapse'
  | 'expand'
  | 'play'
  | 'pause'
  | 'wifi'
  | 'wifi-waiting'
  | 'link'
  | 'mic'
  | 'search'
  | 'close'
  | 'volume'
  | 'volume-x'
  | 'fullscreen'
  | 'fullscreen-exit'
  | 'users'
  | 'download'
  | 'disk'
  | 'upload'
  | 'file'
  | 'activity'
  | 'server'
  | 'order'
  | 'shuffle'
  | 'repeat-one'
  | 'house'
  | 'book'
  | 'gear'
  | 'info'
  | 'shield'
  | 'key'
  | 'user'
  | 'more'
  | 'edit'
  | 'sun'
  | 'moon'
  | 'palette'
  | 'contrast'
  | 'globe'
  | 'gauge'
  | 'sleep'
  | 'waveform'
  | 'heart'
  | 'headphones'
  | 'pin'
  | 'check'
  | 'article';

/** 16 with text, 20 for a control, 24 for a card. Nothing else. */
export type IconSize = 16 | 20 | 24;

const GLYPHS: Record<Exclude<IconName, 'wifi-waiting' | 'order' | 'repeat-one'>, PhosphorGlyph> = {
  back: CaretLeft,
  forward: CaretRight,
  expand: CaretDown,
  collapse: CaretUp,
  play: Play,
  pause: Pause,
  wifi: WifiHigh,
  link: LinkSimple,
  mic: Microphone,
  search: MagnifyingGlass,
  close: X,
  volume: SpeakerHigh,
  'volume-x': SpeakerSlash,
  fullscreen: CornersOut,
  'fullscreen-exit': CornersIn,
  users: Users,
  download: DownloadSimple,
  // The arrow means "moving now"; the disk means "already kept". `server` is
  // already `HardDrives`, so a floppy keeps the two stored things apart.
  disk: FloppyDisk,
  upload: UploadSimple,
  file: File,
  activity: Pulse,
  server: HardDrives,
  // How the next surah is chosen: the order, a shuffled queue, or this one again.
  shuffle: Shuffle,
  house: House,
  book: BookOpen,
  gear: GearSix,
  info: Info,
  shield: ShieldCheck,
  key: Key,
  user: User,
  more: DotsThreeVertical,
  edit: PencilSimple,
  check: Check,
  sun: Sun,
  moon: Moon,
  palette: Palette,
  // A circle half filled: the conventional mark for contrast.
  contrast: CircleHalf,
  globe: GlobeHemisphereWest,
  puzzle: PuzzlePiece,
  gauge: Gauge,
  sleep: MoonStars,
  waveform: Waveform,
  heart: Heart,
  headphones: Headphones,
  pin: PushPin,
  article: Article,
};

/**
 * The two playback-mode glyphs come from open-tarteel, not Phosphor: the
 * ordered mode is its parallel-arrows pair and repeat-one is Material's
 * `MdRepeatOne`, so the control reads the same in both players. Both are
 * `currentColor`, unlike the source files, so the theme still owns the colour.
 */
function OrderGlyph({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg
      viewBox="0 0 1024 1024"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M682.666667 192V298.666667H213.333333v85.333333h469.333334v106.666667L832 341.333333M682.666667 533.333333V640H213.333333v85.333333h469.333334v106.666667l149.333333-149.333333" />
    </svg>
  );
}

function RepeatOneGlyph({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2zm-4-2V9h-1l-2 1v1h1.5v4z" />
    </svg>
  );
}

/** The one animated local glyph: three arcs that answer in turn while nothing seeds. */
function WifiGlyph({ size = 16 }: { size?: number }): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path className="wifi-arc" d="M4.5 9.5a11 11 0 0 1 15 0" />
      <path className="wifi-arc wifi-arc-2" d="M7.8 13a6.5 6.5 0 0 1 8.4 0" />
      <path className="wifi-dot" d="M10.9 16.4a2.2 2.2 0 0 1 2.2 0" />
    </svg>
  );
}

/** `back` and `forward` are directions, not sides: the arrow flips in RTL. */
function isDirectional(name: IconName): boolean {
  return name === 'back' || name === 'forward';
}

/**
 * The one busy indicator: a ring with a gap, rotated by the compositor.
 *
 * It replaces the icon slot in a button so the label never moves, and it is
 * aria-hidden because the control that owns it carries `aria-busy`. The global
 * reduced-motion rule freezes it, which is fine: a button that says it is busy
 * in words does not need a moving part.
 */
export function Spinner({ size = 14 }: { size?: number }): ReactElement {
  return (
    <svg
      className="spinner"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="9" opacity="0.25" />
      <path d="M12 3a9 9 0 0 1 9 9" />
    </svg>
  );
}

export default function Icon({
  name,
  size = 16,
  weight = 'regular',
  className,
}: {
  name: IconName;
  size?: IconSize;
  weight?: 'regular' | 'fill';
  className?: string;
}): ReactElement {
  if (name === 'wifi-waiting') {
    return <WifiGlyph size={size} />;
  }
  if (name === 'order') {
    return <OrderGlyph size={size} />;
  }
  if (name === 'repeat-one') {
    return <RepeatOneGlyph size={size} />;
  }

  const Glyph = GLYPHS[name];
  return (
    <Glyph
      size={size}
      weight={weight}
      aria-hidden="true"
      focusable="false"
      className={cn('icon', isDirectional(name) && 'icon-dir', className)}
    />
  );
}
