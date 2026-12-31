-- Attribution, backup audio, and separate follow-along timing metadata.
--
-- Word timings are stored as normalized per-surah JSON files under
-- `<DATA_DIR>/timings/<reciterId>/<surah>.json` rather than inside `.torrent`
-- archives, so timings can be refreshed from Fanar (Itqan CMS) or MP3Quran v4
-- without changing any torrent infohash.

ALTER TABLE reciters ADD COLUMN publisher_name TEXT;
ALTER TABLE reciters ADD COLUMN content_license TEXT;
ALTER TABLE reciters ADD COLUMN tariq_code TEXT;
ALTER TABLE reciters ADD COLUMN media_backup_base TEXT;
ALTER TABLE reciters ADD COLUMN timing_provider TEXT;
ALTER TABLE reciters ADD COLUMN timing_release TEXT;
ALTER TABLE reciters ADD COLUMN timing_edition TEXT;
ALTER TABLE reciters ADD COLUMN timing_surahs INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reciters ADD COLUMN timing_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reciters ADD COLUMN timing_updated_at TEXT;
