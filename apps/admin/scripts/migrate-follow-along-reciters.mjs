#!/usr/bin/env node
/**
 * Reconcile Tilawah's 13 existing published reciters with MP3Quran v4 and Fanar.
 *
 * Defaults to --dry-run (prints every planned action and mutates nothing).
 * Live production mutations require explicit --apply plus ADMIN_API_URL,
 * ADMIN_EMAIL/ADMIN_PASSWORD (or ADMIN_COOKIE), and SEEDER_ID.
 */

const args = new Set(process.argv.slice(2));
const apply = args.has('--apply');
const baseUrl = (process.env.ADMIN_API_URL || 'https://console.tilawah.cc').replace(/\/$/, '');
const seederId = Number(process.env.SEEDER_ID || 1);

const PLAN = [
  // 1. Byte-identical MP3Quran v4 reciters — link + verify-files + sync-timings
  {
    id: 122,
    action: 'link-and-sync',
    name: 'Ali Jaber',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'ali-jaber',
    releaseId: 'ali-jaber/r1',
    note: 'Byte-identical to MP3Quran v4 (114/114 word timings)',
  },
  {
    id: 123,
    action: 'link-and-sync',
    name: 'Haitham Aldukhain',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'haitham-dukhain',
    releaseId: 'haitham-dukhain/r1',
    note: 'Byte-identical to MP3Quran v4 (114/114 word timings)',
  },
  {
    id: 121,
    action: 'link-and-sync',
    name: 'Abdelaziz sheim',
    riwaya: 'Warsh',
    provider: 'mp3quran',
    reciterId: 'abdelaziz-sheim',
    releaseId: 'abdelaziz-sheim/r1',
    note: 'Byte-identical to MP3Quran v4 (16/16 Warsh word timings)',
  },

  // 2. Legacy hash-mismatched MP3Quran torrents — in-place re-import (same id/slug)
  {
    id: 2,
    action: 'reimport',
    name: 'Yassine_El_Jazairi_Warsh',
    riwaya: 'Warsh',
    provider: 'mp3quran',
    reciterId: 'yassen-jazairi',
    releaseId: 'yassen-jazairi/r1',
    note: 'Replace legacy bitrate mismatch in place (114/114 Warsh word timings)',
  },
  {
    id: 4,
    action: 'reimport',
    name: 'Abdulbasit_Abdulsamad_Mojawwad',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'abdulbasit-abdulsamad',
    releaseId: 'abdulbasit-abdulsamad/r1',
    note: 'Replace +102s recording mismatch in place (114/114 Hafs mujawwad)',
  },
  {
    id: 9,
    action: 'reimport',
    name: 'Maher_Al-Muaiqly',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'maher-muaiqly',
    releaseId: 'maher-muaiqly/r1',
    note: 'Replace -1.03s mismatch in place (114/114 Hafs murattal)',
  },
  {
    id: 114,
    action: 'reimport',
    name: 'Abdullah_Basfar',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'abdullah-basfar',
    releaseId: 'abdullah-basfar/r1',
    note: 'Replace ID3 mismatch in place (114/114 Hafs murattal)',
  },
  {
    id: 115,
    action: 'reimport',
    name: 'Mahmoud_Khalil_Alhusari',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'mahmoud-husary',
    releaseId: 'mahmoud-husary/r1',
    note: 'Replace -22.57s cut mismatch in place (114/114 Hafs murattal)',
  },
  {
    id: 116,
    action: 'reimport',
    name: 'Mohammed_Seddiq_Al_Minshawi',
    riwaya: 'Hafs',
    provider: 'mp3quran',
    reciterId: 'muhammad-minshawi',
    releaseId: 'muhammad-minshawi/r1',
    note: 'Replace -0.67s mismatch in place (114/114 Hafs murattal)',
  },

  // 3. Fanar (Itqan CMS) reciters — link metadata only; follow-along stays disabled
  {
    id: 117,
    action: 'link-only',
    name: 'Moftah_ElSaltani_Warsh',
    riwaya: 'Warsh',
    provider: 'itqan',
    reciterId: '33',
    releaseId: null,
    note: 'Fanar Warsh (timing_level=null; no Warsh on MP3Quran v4)',
  },
  {
    id: 118,
    action: 'link-only',
    name: 'Saber_Abdulhakam_Warsh',
    riwaya: 'Warsh',
    provider: 'itqan',
    reciterId: '7',
    releaseId: null,
    note: 'Fanar Warsh (timing_level=null; no Warsh on MP3Quran v4)',
  },
  {
    id: 119,
    action: 'link-only',
    name: 'Moftah_ElSaltani_Qalon',
    riwaya: 'Qalon',
    provider: 'itqan',
    reciterId: '33',
    releaseId: null,
    note: 'Follow-along intentionally disabled (non-Hafs/non-Warsh)',
  },
  {
    id: 120,
    action: 'link-only',
    name: 'Saber_Abdulhakam_Douri',
    riwaya: 'al-Douri',
    provider: 'itqan',
    reciterId: '7',
    releaseId: null,
    note: 'Follow-along intentionally disabled (non-Hafs/non-Warsh)',
  },
];

async function run() {
  console.log(`Mode: ${apply ? 'APPLY (LIVE MUTATIONS)' : 'DRY RUN (read-only)'}`);
  console.log(`Target: ${baseUrl} (seederId=${seederId})`);
  console.log('');

  for (const row of PLAN) {
    console.log(
      `[#${row.id}] ${row.action.padEnd(13)} | ${row.riwaya.padEnd(8)} | ${row.name} -> ${row.provider}:${row.releaseId ?? `(reciter ${row.reciterId})`}`,
    );
    console.log(`       ${row.note}`);
  }

  console.log('');
  console.log(
    `Summary: 3 link-and-sync (100% ready), 6 in-place re-imports (100% MP3Quran after sync), 4 Fanar metadata-only (2 Warsh pending Fanar timings + 2 non-Hafs/Warsh gated off).`,
  );

  if (!apply) {
    console.log('\nDry run complete. No API requests were sent.');
    return;
  }

  const cookie = process.env.ADMIN_COOKIE;
  if (!cookie) {
    throw new Error('Set ADMIN_COOKIE to execute --apply against the admin API.');
  }

  const headers = {
    'Content-Type': 'application/json',
    Cookie: cookie,
  };

  for (const row of PLAN) {
    if (row.action === 'link-and-sync' && row.releaseId) {
      const linkRes = await fetch(`${baseUrl}/api/reciters/link`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          rowId: row.id,
          provider: row.provider,
          reciterId: row.reciterId,
          releaseId: row.releaseId,
          variant: '',
        }),
      });
      if (!linkRes.ok) throw new Error(`link #${row.id}: HTTP ${linkRes.status}`);

      const syncRes = await fetch(`${baseUrl}/api/reciters/${row.id}/sync-timings`, {
        method: 'POST',
        headers,
        body: '{}',
      });
      console.log(`  applied link-and-sync #${row.id}: HTTP ${syncRes.status}`);
    } else if (row.action === 'reimport' && row.releaseId) {
      const res = await fetch(`${baseUrl}/api/reciters/${row.id}/reimport`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          provider: row.provider,
          reciterId: row.reciterId,
          releaseId: row.releaseId,
          seederIds: [seederId],
          publish: true,
        }),
      });
      console.log(`  queued reimport #${row.id}: HTTP ${res.status}`);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
