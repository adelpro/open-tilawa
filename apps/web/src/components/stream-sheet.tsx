import Icon from '@/components/icons';
import Sheet from '@/components/sheet';
import StreamSourceIcon from '@/components/stream-source-icon';
import { useLocale } from '@/hooks/use-locale';
import type { Messages } from '@/i18n/messages';
import type { TorrentInfo } from '@/types';
import { formatBytes, formatSpeed } from '@/utils/format-bytes';
import type { StreamSource } from '@/utils/stream-source';

type Row = { label: string; value: string; icon: 'users' | 'download' | 'upload' | 'disk' | 'activity' | 'file' };

function rowsFor(torrent: TorrentInfo | undefined, t: Messages): Row[] {
  return [
    { label: t.stream.peers, value: `${torrent?.peers ?? 0}`, icon: 'users' },
    { label: t.stream.down, value: formatSpeed(torrent?.downloadSpeed), icon: 'download' },
    { label: t.stream.up, value: formatSpeed(torrent?.uploadSpeed), icon: 'upload' },
    { label: t.stream.downloaded, value: formatBytes(torrent?.downloaded), icon: 'disk' },
    { label: t.stream.progress, value: `${((torrent?.progress ?? 0) * 100).toFixed(1)}%`, icon: 'activity' },
    { label: t.stream.files, value: `${torrent?.files.length ?? 0}`, icon: 'file' },
  ];
}

/** Stream diagnostics popup: live P2P peer counts, speeds, and transfer progress. */
export default function StreamSheet({
  open,
  onClose,
  source,
  torrent,
}: {
  open: boolean;
  onClose: () => void;
  source: StreamSource;
  torrent: TorrentInfo | undefined;
  surahId?: number;
  webSeedUrl?: string | null;
}) {
  const { t } = useLocale();

  const sourceLabel =
    source === 'mixed'
      ? t.source.mixed
      : source === 'webseed' || source === 'direct'
        ? t.source.webseed
        : source === 'connected'
          ? t.source.connected
          : t.source.waiting;

  return (
    <Sheet title={t.stream.title} open={open} onClose={onClose} size="auto">
      <div className="px-4 py-4">
        <dl className="space-y-3">
          <div className="flex items-center justify-between gap-6">
            <dt className="flex items-center gap-2 text-[0.875rem] text-muted">
              <StreamSourceIcon source={source} />
              {t.stream.source}
            </dt>
            <dd className="text-[0.875rem] font-medium text-ink">{sourceLabel}</dd>
          </div>
          {source === 'direct' ? (
            <p className="text-[0.8125rem] leading-relaxed text-muted">{t.stream.directNote}</p>
          ) : null}
          {rowsFor(torrent, t).map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-6">
              <dt className="flex items-center gap-2 text-[0.875rem] text-muted">
                <Icon name={row.icon} />
                {row.label}
              </dt>
              <dd className="tnum text-[0.875rem] text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>

        {source === 'waiting' && (
          <p className="mt-3 text-[0.75rem] leading-relaxed text-muted">{t.stream.waitingNote}</p>
        )}
      </div>
    </Sheet>
  );
}
