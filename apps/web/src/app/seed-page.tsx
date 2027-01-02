import type { ReactNode } from 'react';

import Icon from '@/components/icons';
import Link from '@/components/link';
import { ChromeMark, EdgeMark, FirefoxMark } from '@/components/store-marks';
import { STORE_URLS } from '@/constants/stores';
import { useLocale } from '@/hooks/use-locale';

function Fold({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <details id={id} className="mt-4 scroll-mt-24 border-b border-line/60 pb-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-[1rem] font-semibold text-ink">
        {title}
        <Icon
          name="forward"
          size={16}
          className="icon-dir shrink-0 text-muted transition-transform [details[open]_&]:rotate-90"
        />
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

export default function SeedPage() {
  const { t } = useLocale();
  const copy = t.seedPage;
  const stores = [
    { key: 'chrome', label: t.extensionPage.browsers.chrome, Mark: ChromeMark, href: STORE_URLS.chrome },
    { key: 'firefox', label: t.extensionPage.browsers.firefox, Mark: FirefoxMark, href: STORE_URLS.firefox },
    { key: 'edge', label: t.extensionPage.browsers.edge, Mark: EdgeMark, href: STORE_URLS.edge },
  ];

  return (
    <main className="page-screen">
      <div className="w-full max-w-[520px] lg:max-w-[700px]">
        <div className="seed-hero">
          <h1 className="text-[3rem] font-semibold leading-[1.05] text-ink lg:text-[6rem]">
            {copy.title}
          </h1>
          <p className="mt-5 text-[1.125rem] leading-relaxed text-ink lg:text-[1.25rem]">
            {copy.lede}
          </p>
          <a
            href="#extension"
            className="press mt-6 inline-flex min-h-11 items-center gap-2 bg-ink px-5 text-[0.9375rem] font-semibold text-invert"
          >
            {copy.cta}
            <Icon name="forward" size={16} className="icon-dir" />
          </a>
        </div>

        <nav
          aria-label={copy.anchors.label}
          className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line/60 py-3 text-[0.875rem]"
        >
          <span className="text-muted">{copy.anchors.label}</span>
          <a href="#how" className="press text-ink underline underline-offset-4">
            {copy.anchors.how}
          </a>
          <a href="#extension" className="press text-ink underline underline-offset-4">
            {copy.anchors.extension}
          </a>
          <a href="#faq" className="press text-ink underline underline-offset-4">
            {copy.anchors.faq}
          </a>
        </nav>

        <section id="how" className="seed-section mt-14 scroll-mt-24">
          <h2 className="text-[1.25rem] font-semibold leading-snug text-ink">{copy.how.title}</h2>
          <p className="mt-3 text-[1rem] leading-relaxed text-ink">{copy.how.p1}</p>
          <p className="mt-3 text-[1rem] leading-relaxed text-ink">{copy.how.p2}</p>
        </section>

        <section id="extension" className="seed-section mt-14 scroll-mt-24 border-t border-line pt-10">
          <h2 className="text-[1.5rem] font-semibold leading-snug text-ink">{copy.extension.title}</h2>
          <p className="mt-3 text-[1rem] leading-relaxed text-ink">{copy.extension.lede}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {copy.extension.browsers.map((browser) => (
              <li
                key={browser}
                className="inline-flex min-h-9 items-center border border-line px-3 text-[0.875rem] text-muted"
              >
                {browser}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            {stores.map((store) =>
              store.href ? (
                <a
                  key={store.key}
                  href={store.href}
                  target="_blank"
                  rel="noreferrer"
                  className="press inline-flex min-h-11 items-center gap-2 border border-ink bg-ink px-5 text-[0.9375rem] font-semibold text-invert"
                >
                  <store.Mark size={20} />
                  {store.label}
                  <Icon name="forward" size={16} className="icon-dir" />
                </a>
              ) : null,
            )}
          </div>
          <Link
            to={{ name: 'extension' }}
            className="press mt-5 inline-flex min-h-10 items-center gap-2 text-[0.9375rem] font-semibold text-ink underline underline-offset-4"
          >
            {copy.extension.link}
            <Icon name="forward" size={16} className="icon-dir" />
          </Link>
        </section>

        <section id="faq" className="seed-section mt-14 scroll-mt-24 border-t border-line pt-10">
          <h2 className="text-[1.25rem] font-semibold leading-snug text-ink">{copy.faq.title}</h2>
          <div className="mt-4">
            {copy.faq.items.map((item) => (
              <Fold key={item.q} title={item.q}>
                <p className="text-[1rem] leading-relaxed text-ink">{item.a}</p>
              </Fold>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
