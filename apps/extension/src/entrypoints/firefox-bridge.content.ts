import { browser } from 'wxt/browser';
import { parsePlayMessage } from '@/lib/follow';

/**
 * Firefox does not support `externally_connectable` from web pages.
 * This minimal relay listens strictly on `https://tilawah.cc/*` for the same
 * single `tilawah:play` window message (40-hex infohash only) and forwards it
 * to the background listener. Zero DOM reads, zero extra permissions, and
 * excluded from Chrome/Edge MV3 builds via `include: ['firefox']`.
 */
export default defineContentScript({
  matches: ['https://tilawah.cc/*'],
  include: ['firefox'],
  runAt: 'document_idle',
  main() {
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window || event.origin !== 'https://tilawah.cc') return;
      const parsed = parsePlayMessage(event.data);
      if (!parsed) return;
      void browser.runtime
        .sendMessage({ type: 'tilawah:play', infohash: parsed.infohash })
        .catch(() => undefined);
    });
  },
});
