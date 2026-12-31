#!/usr/bin/env node
/**
 * Verify all pinned Hafs and Warsh (v3.0.10) follow-along data, printed
 * Mushaf layouts (8,820 Hafs / 8,819 Warsh lines), and KFGQPC Warsh font
 * glyph coverage offline.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

const failures = [];
const check = (label, actual, expected) => {
  if (actual !== expected) {
    failures.push(`${label}: expected ${expected}, got ${actual}`);
  }
};

// 1. Verify Hafs corpus & tajweed
const hafsDir = join(WEB, 'public/data/quran');
const hafsManifest = JSON.parse(await readFile(join(hafsDir, 'manifest.json'), 'utf8'));
check('hafs schema', hafsManifest.schema, 1);
check('hafs text sha256', hafsManifest.text.sha256, 'abe6447a5d29bb126383ba9120628060cf96dc9ef5b402a506fc251f6ed0b9a2');
check('hafs tajweed sha256', hafsManifest.tajweed.sha256, '151d616ad37a4cc21a80f20d5e1104c5b408375107ddd4d71247dea4c05ebf67');
check('hafs files count', hafsManifest.files.length, 114);

let hafsAyahs = 0;
let hafsWords = 0;
const hafsCorpus = [];
for (const entry of hafsManifest.files) {
  const buf = await readFile(join(hafsDir, `${entry.surah}.json`));
  check(`hafs ${entry.surah}.json sha256`, sha256(buf), entry.sha256);
  const data = JSON.parse(buf.toString('utf8'));
  for (const ayah of data.ayahs) {
    hafsCorpus.push(ayah.t);
    hafsWords += ayah.w;
    hafsAyahs++;
  }
}
check('hafs corpus sha256', sha256(hafsCorpus.join('\n')), hafsManifest.corpusSha256);
check('hafs ayahs', hafsAyahs, 6236);
check('hafs words', hafsWords, 77878);

// 2. Verify Warsh v3.0.10 corpus & tajweed
const warshDir = join(WEB, 'public/data/quran/warsh');
const warshManifest = JSON.parse(await readFile(join(warshDir, 'manifest.json'), 'utf8'));
check('warsh schema', warshManifest.schema, 1);
check('warsh phonemizer version', warshManifest.tajweed.version, '3.0.10');
check('warsh text sha256', warshManifest.text.sha256, '895afacb310d319d1f75f112f675732b9f783b4ff85e2d272a6d118c4fbdbc3d');
check('warsh tajweed sha256', warshManifest.tajweed.sha256, '3bfe968a04da5d5c87933875db757bd0fce6e1d476c78f016428c2d7edc3e013');
check('warsh canonDigest', warshManifest.tajweed.canonDigest, 'cfd0519a9e2f1d4a190a84ea7f83709b');
check('warsh blocked', warshManifest.tajweed.blocked, 0);
check('warsh files count', warshManifest.files.length, 114);

let warshVerses = 0;
let warshWords = 0;
let warshAnnotations = 0;
let warshAnnotated = 0;
let warshInvalidRanges = 0;
const warshCorpus = [];
for (const entry of warshManifest.files) {
  const buf = await readFile(join(warshDir, `${entry.surah}.json`));
  check(`warsh ${entry.surah}.json sha256`, sha256(buf), entry.sha256);
  const data = JSON.parse(buf.toString('utf8'));
  for (const ayah of data.ayahs) {
    if (ayah.r.length > 0) warshAnnotated++;
    warshAnnotations += ayah.r.length;
    for (const [, start, end] of ayah.r) {
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > ayah.t.length) {
        warshInvalidRanges++;
      }
    }
    warshCorpus.push(ayah.t);
    warshWords += ayah.w;
    warshVerses++;
  }
}
check('warsh corpus sha256', sha256(warshCorpus.join('\n')), warshManifest.corpusSha256);
check('warsh verses', warshVerses, 6214);
check('warsh words', warshWords, 77425);
check('warsh annotated verses', warshAnnotated, 6133);
check('warsh annotations', warshAnnotations, 50043);
check('warsh invalid ranges', warshInvalidRanges, 0);

// 3. Verify printed Mushaf line counts
const verifyLayout = async (label, dir, expectedLines, expectedPages, expectedWords, expectedMarkers) => {
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  let lines = 0;
  let words = 0;
  let markers = 0;
  const pages = new Set();
  for (const entry of manifest.files) {
    const buf = await readFile(join(dir, 'lines', `${entry.surah}.json`));
    check(`${label} ${entry.surah}.json sha256`, sha256(buf), entry.sha256);
    const data = JSON.parse(buf.toString('utf8'));
    lines += data.lines.length;
    for (const line of data.lines) {
      pages.add(line.page);
      for (const [, ord] of line.words) {
        if (ord === 0) markers++;
        else words++;
      }
    }
  }
  check(`${label} pages`, pages.size, expectedPages);
  check(`${label} lines`, lines, expectedLines);
  check(`${label} words`, words, expectedWords);
  check(`${label} markers`, markers, expectedMarkers);
};

await verifyLayout('hafs layout', join(WEB, 'public/data/mushaf'), 8820, 604, 77429, 6236);
await verifyLayout('warsh layout', join(WEB, 'public/data/mushaf/warsh'), 8819, 604, 77425, 6214);

// 4. Verify font files & EULA digests
check(
  'kfgqpc-warsh.ttf sha256',
  sha256(await readFile(join(WEB, 'public/fonts/kfgqpc-warsh.ttf'))),
  '57e48b5ac7bd7c17fb1f727853376dc9fd01e49d7cfad4dc851981991159cca1',
);
check(
  'KFGQPC-WARSH-EULA.txt sha256',
  sha256(await readFile(join(WEB, 'public/fonts/KFGQPC-WARSH-EULA.txt'))),
  'fab9ab52b630bc37eeda7ff3754fe2f427c1d768a092e66c14026a74e616f0db',
);
check(
  'digitalkhatt-madina.otf sha256',
  sha256(await readFile(join(WEB, 'public/fonts/digitalkhatt-madina.otf'))),
  '1df4fbe15aeba013a7ce7fcc89cddba1e5ba3798e451dca7aec7bdd53b442aae',
);
check(
  'amiri-regular.woff2 sha256',
  sha256(await readFile(join(WEB, 'public/fonts/amiri-regular.woff2'))),
  'e570f3fd5215a0b96f62231f894c918c9b9532bb447cfff97ac323a9d78cd916',
);

// 5. Verify KFGQPC Warsh cmap covers every non-space codepoint in Warsh v3.0.10
const fontBuf = await readFile(join(WEB, 'public/fonts/kfgqpc-warsh.ttf'));
const tables = fontBuf.readUInt16BE(4);
let cmapOffset = -1;
for (let i = 0; i < tables; i++) {
  const at = 12 + i * 16;
  if (fontBuf.toString('latin1', at, at + 4) === 'cmap') {
    cmapOffset = fontBuf.readUInt32BE(at + 8);
    break;
  }
}
const subCount = fontBuf.readUInt16BE(cmapOffset + 2);
let sub = -1;
for (let i = 0; i < subCount; i++) {
  const at = cmapOffset + 4 + i * 8;
  const off = cmapOffset + fontBuf.readUInt32BE(at + 4);
  const fmt = fontBuf.readUInt16BE(off);
  if (fmt === 4 || fmt === 12) {
    sub = off;
    if (fmt === 12) break;
  }
}
const covered = new Set();
const fmt = fontBuf.readUInt16BE(sub);
if (fmt === 4) {
  const segs = fontBuf.readUInt16BE(sub + 6) / 2;
  const ends = sub + 14;
  const starts = ends + segs * 2 + 2;
  for (let i = 0; i < segs; i++) {
    const end = fontBuf.readUInt16BE(ends + i * 2);
    const start = fontBuf.readUInt16BE(starts + i * 2);
    if (end === 0xffff) continue;
    for (let c = start; c <= end; c++) covered.add(c);
  }
} else {
  const groups = fontBuf.readUInt32BE(sub + 12);
  for (let i = 0; i < groups; i++) {
    const at = sub + 16 + i * 12;
    const start = fontBuf.readUInt32BE(at);
    const end = fontBuf.readUInt32BE(at + 4);
    for (let c = start; c <= end; c++) covered.add(c);
  }
}
const used = new Set();
for (const line of warshCorpus) {
  for (const ch of line) {
    if (ch !== ' ') used.add(ch.codePointAt(0));
  }
}
const missing = [...used].filter((cp) => !covered.has(cp));
if (missing.length > 0) {
  failures.push(`kfgqpc-warsh.ttf missing ${missing.length} codepoint(s): ${missing.map((c) => `U+${c.toString(16).toUpperCase()}`).join(', ')}`);
}

if (failures.length > 0) {
  console.error(`verify-quran-data failed (${failures.length}):`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}

console.log(`ok: Hafs ${hafsAyahs} ayahs, ${hafsWords} words, 8820 printed lines`);
console.log(`ok: Warsh v3.0.10 ${warshVerses} verses, ${warshWords} words, ${warshAnnotations} annotations (${warshAnnotated} verses, 0 blocked), 8819 printed lines, ${used.size} font codepoints covered`);
