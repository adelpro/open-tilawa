export interface Mp3QuranV4Recitation {
  id: number;
  code: string;
  reciter: { id: number; name: string; code: string };
  riwayahs: { code: string; qiraah?: string; name: string }[];
  tariq: string | null;
  wajh: string | null;
  style: string | null;
  has_ayah_timings?: boolean;
  coverage?: { complete?: boolean; surahs?: number[] };
  audio?: { base?: string; files?: { original?: string } };
}

export interface Mp3QuranV4Page {
  data: Mp3QuranV4Recitation[];
  links?: { next?: string | null };
}

export interface Mp3QuranV4TimingRelease {
  release: string;
  created_at?: string;
  manifest_url: string;
  recitation_url_template: string;
}

export interface Mp3QuranV4TimingManifest {
  release: string;
  files?: {
    recitation_id: number;
    surah: number;
    status: string;
    gate_reason?: string | null;
    release?: string;
  }[];
}

export interface Mp3QuranV4TimingBundle {
  release: string;
  recitation_id: number;
  surahs: Record<
    string,
    {
      word_timings?: {
        recitation_id?: number;
        surah?: number;
        duration_ms?: number;
        audio?: { sha256?: string; bytes?: number };
        alignment?: {
          release?: string;
          text_source?: { edition?: string; url?: string };
        };
        ayahs?: Record<string, Record<string, unknown[]>>;
      };
      ayah_timings?: {
        surah?: number;
        complete?: boolean;
        ayahs?: [number, number, number][];
      };
    }
  >;
}
