import { escapeHtml } from './html.mjs';

/**
 * The static words of `/seed` for crawlers and readers without JavaScript.
 *
 * Tilawah v2 needs no external torrent app or self-hosted storage node; the
 * browser add-on (Tilawah Companion) is the dedicated P2P booster.
 */
export function seedBody(page, { extensionHref, storeUrls }) {
  const escape = escapeHtml;

  const fold = (title, body) =>
    `<details><summary>${escape(title)}</summary>${body}</details>`;

  const storeLinks = [
    storeUrls?.chrome ? `<li><a href="${escape(storeUrls.chrome)}" rel="noreferrer" target="_blank">Chrome</a></li>` : '',
    storeUrls?.firefox ? `<li><a href="${escape(storeUrls.firefox)}" rel="noreferrer" target="_blank">Firefox</a></li>` : '',
    storeUrls?.edge ? `<li><a href="${escape(storeUrls.edge)}" rel="noreferrer" target="_blank">Edge</a></li>` : '',
  ]
    .filter(Boolean)
    .join('');

  return (
    `<h1>${escape(page.title)}</h1><p>${escape(page.lede)}</p>` +
    `<nav aria-label="${escape(page.anchors.label)}"><span>${escape(page.anchors.label)}</span>` +
    `<a href="#how">${escape(page.anchors.how)}</a>` +
    `<a href="#extension">${escape(page.anchors.extension)}</a>` +
    `<a href="#faq">${escape(page.anchors.faq)}</a></nav>` +
    `<section id="how"><h2>${escape(page.how.title)}</h2>` +
    `<p>${escape(page.how.p1)}</p><p>${escape(page.how.p2)}</p></section>` +
    `<section id="extension"><h2>${escape(page.extension.title)}</h2>` +
    `<p>${escape(page.extension.lede)}</p><ul>` +
    page.extension.browsers.map((browser) => `<li>${escape(browser)}</li>`).join('') +
    `</ul>` +
    (storeLinks ? `<ul>${storeLinks}</ul>` : '') +
    `<p><a href="${escape(extensionHref)}">${escape(page.extension.link)}</a></p></section>` +
    `<section id="faq"><h2>${escape(page.faq.title)}</h2>` +
    page.faq.items.map((item) => fold(item.q, `<p>${escape(item.a)}</p>`)).join('') +
    `</section>`
  );
}
