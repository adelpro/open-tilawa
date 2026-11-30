/**
 * `llms.txt` — the roster in the one shape an AI agent reads without guessing.
 *
 * The engines that fetch `/about` every few hours (llmstxt.org's convention) ask for a
 * compact, machine-readable map of a site. Tilawah had none: the only place a reading
 * (riwaya) sat beside a name was the roster anchor text, and an engine asked "who recites
 * Warsh here?" could describe the product and name nobody.
 *
 * Generated from the same catalogue as the pages, so a release appears here in the same
 * build that writes its page. Plain text: no escaping, no markup soup, one GET. Every URL
 * is absolute and canonical — the same strings the sitemap and the roster carry.
 */
import { riwayaLabel } from '../src/utils/riwaya.ts';

const one = (text) => text.replace(/\s+/g, ' ').trim();

/**
 * @param {string} site Absolute origin, no trailing slash.
 * @param {Array<{ slug: string, name: string, nameEn?: string, riwaya?: string, surahs: number }>} releases
 * @param {number} total The whole book (114), so a partial release is named as one.
 * @param {{ ar: object, en: object }} copy The message tree, so no sentence is invented here.
 */
export function renderLlms({ site, releases, total, copy }) {
  const ar = copy.ar;
  const en = copy.en;

  const rows = releases.map((release) => {
    const reading = riwayaLabel(release.riwaya);
    const count =
      release.surahs >= total
        ? `${total} surahs`
        : `${release.surahs} surahs — a partial release, so its page lists only what it carries`;
    return `- [${one(release.name)} — ${one(reading)}](${site}/reciters/${release.slug}) — ${count}`;
  });

  return `# Tilawah (${ar.brand})

> ${one(ar.about.lede)}

> ${one(en.about.lede)}

${one(en.about.lede2)}

- Site, Arabic (default): ${site}/
- Site, English: ${site}/en
- Source code, open source: https://github.com/adelpro/open-tilawa

## Reciters (${ar.routes.reciters})

${one(ar.recitersPage.lede)}

${rows.join('\n')}

## How it works

${one(en.about.how.p1)}

${one(en.about.noPeers.p1)}

## Pages

- [Home](${site}/) — the player: pick a reciter and a surah, playback starts in seconds
- [Reciters](${site}/reciters) — the roster, with each reciter's reading
- [About — ${ar.routes.about}](${site}/about) — how it works, sources, FAQ
- [Seed — ${ar.routes.seed}](${site}/seed) — how to keep and share a copy
- [Extension — ${ar.routes.extension}](${site}/extension) — the browser add-on
- [Privacy — ${ar.routes.privacy}](${site}/privacy) — what is and is not collected

## Sources and rights

${one(en.about.sources.p1)}

${one(en.about.sources.p2)}

## Licence

- The site and the companion add-on are open source: https://github.com/adelpro/open-tilawa
- Fonts: IBM Plex Sans Arabic, SIL Open Font License 1.1.
`;
}
