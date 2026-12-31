import type { AyahData } from './types';

export interface WordSpan {
  start: number;
  end: number;
}

export interface IndexedWord extends WordSpan {
  /** 1-based position in the verbatim text, basmala included. */
  storedIndex: number;
  /** What a timing provider calls this word; null for basmala words. */
  providerIndex: number | null;
}

export function wordSpans(text: string): WordSpan[] {
  const spans: WordSpan[] = [];
  let start = -1;
  for (let index = 0; index <= text.length; index++) {
    const isSpace = index === text.length || text[index] === ' ';
    if (!isSpace && start === -1) start = index;
    else if (isSpace && start !== -1) {
      spans.push({ start, end: index });
      start = -1;
    }
  }
  return spans;
}

export function toProviderIndex(storedIndex: number, basmalaWords: number): number | null {
  return storedIndex <= basmalaWords ? null : storedIndex - basmalaWords;
}

export function indexWords(ayah: AyahData): IndexedWord[] {
  return wordSpans(ayah.t).map((span, position) => ({
    ...span,
    storedIndex: position + 1,
    providerIndex: toProviderIndex(position + 1, ayah.b),
  }));
}

/**
 * MP3Quran v4 splits `بَعْدَمَا` into two timed words in these Hafs ayat.
 * Both halves point to the same stored word, and everything after shifts down by 1.
 */
export const MP3QURAN_V4_SPLITS: Readonly<Record<string, number>> = {
  '2:181': 3,
  '8:6': 4,
  '13:37': 8,
};

export function storedFromMp3quranV4(ayahKey: string, providerWord: number): number {
  const split = MP3QURAN_V4_SPLITS[ayahKey];
  if (!split) return providerWord;
  if (providerWord < split) return providerWord;
  if (providerWord <= split + 1) return split;
  return providerWord - 1;
}
