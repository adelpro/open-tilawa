export interface ItqanRecitation {
  id: number;
  name: string;
  publisher?: { id: number; name: string } | null;
  license?: string | null;
  timing_level?: 'word' | 'ayah' | null;
  reciter: { id: number; name: string };
  riwayah: { id: number; name: string } | null;
  surahs_count: number;
  qualities?: { name: string; slug: string; is_default: boolean }[];
  folders?: { name: string; slug: string; is_default: boolean }[];
}

export interface ItqanListResponse {
  count: number;
  results: ItqanRecitation[];
}

export interface ItqanTrack {
  surah_number: number;
  surah_name: string;
  audio_url: string;
  size_bytes: number;
  duration_ms?: number | null;
  sha256?: string | null;
  ayahs_timings?: { ayah_key: string; start_ms: number; end_ms: number }[];
  words_timings?: {
    ayah_key: string;
    order?: number;
    position?: number;
    start_ms: number;
    end_ms: number;
  }[];
}

export interface ItqanDetailResponse {
  count: number;
  results: ItqanTrack[];
}
