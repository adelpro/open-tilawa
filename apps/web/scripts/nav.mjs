/**
 * The header, written down.
 *
 * The app's top bar is React: it mounts into `#root`, so the prerendered documents had
 * no navigation at all — the home was an `<h1>` and one sentence, and anything reading
 * raw HTML (a crawler that does not render, an agent, a text-mode browser) found no path
 * to the roster or the About page. These are the same destinations the top bar reaches,
 * as plain links; React replaces `#root` on mount, so nothing is duplicated and nothing
 * here pretends to be interactive.
 *
 * Links are absolute and come from the router, so an English page links the English
 * tree and a canonicalised twin still points at the page that owns the content.
 */
import { escapeHtml as escape } from './html.mjs';

/**
 * @param {string} label The nav's accessible name — the site's own brand string.
 * @param {Array<{ href: string, text: string, current?: boolean }>} items In header order.
 */
export function staticNav({ label, items }) {
  const links = items
    .map(
      ({ href, text, current }) =>
        `<a href="${escape(href)}"${current ? ' aria-current="page"' : ''}>${escape(text)}</a>`,
    )
    .join(' ');
  return `<header><nav aria-label="${escape(label)}">${links}</nav></header>`;
}
