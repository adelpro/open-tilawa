import { useCallback, useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { useI18n } from '../lib/i18n';
import { bytes, sqliteTime } from '../lib/format';
import { Button } from '../components/Button';
import { Field, Input } from '../components/Field';
import { Chip, Notice } from '../components/Chip';
import { NodeCard } from '../components/NodeCard';
import type { NodeMetric } from '../components/NodeCard';
import { Panel } from '../components/Panel';
import { SkeletonRows } from '../components/Skeleton';
import { ConfirmModal } from '../components/ConfirmModal';
import { FormModal } from '../components/FormModal';

interface ServiceOverview {
  id: number;
  name: string;
  url: string;
  /** 'ws' services are checked with a handshake, not a request. */
  kind: 'http' | 'ws';
  ok: boolean | null;
  latencyMs: number | null;
  version: string | null;
  detail: string | null;
  lastCheckedAt: string | null;
  uptime24h: number | null;
  timeline: (number | null)[];
}

interface ServiceCheck {
  checkedAt: string;
  ok: boolean;
  latencyMs: number | null;
  detail: string | null;
}

interface NodeRow {
  id: number;
  name: string;
  url: string;
  status: string;
  version: string | null;
  headroomBytes: number | null;
  lastSeen: string | null;
}

interface TurnRow {
  id: number;
  name: string;
  url: string;
  status: string;
  latencyMs: number | null;
  lastSeen: string | null;
  uptime24h: number | null;
  timeline: (number | null)[];
}

interface Overview {
  services: ServiceOverview[];
  seeders: NodeRow[];
  turns: TurnRow[];
}

/**
 * One page for the whole stack: each service's current state, its version and a
 * 24-hour timeline, plus the nodes and TURN servers that keep their own probes.
 *
 * The page never triggers the checks itself: a scheduler does that every five
 * minutes, so what is shown is history rather than "whatever loaded just now".
 * "Check now" exists for the moment an operator is looking at a red bar.
 */
export function Status(): ReactElement {
  const { user } = useSession();
  const { t, locale } = useI18n();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ServiceOverview | null>(null);

  const load = useCallback(async () => {
    try {
      setOverview(await api<Overview>('/status'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('status.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function checkNow(): Promise<void> {
    setBusy('check');
    setError(null);
    try {
      setOverview(await api<Overview>('/status/check', { method: 'POST' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('status.checkFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function addService(): Promise<void> {
    if (!name.trim() || !url.trim()) return;
    setBusy('add');
    setError(null);
    try {
      await api('/status/services', {
        method: 'POST',
        body: { name: name.trim(), url: url.trim() },
      });
      setName('');
      setUrl('');
      setShowAdd(false);
      setMessage(t('status.added'));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('status.addFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function removeService(id: number): Promise<void> {
    setBusy(`remove-${id}`);
    setError(null);
    try {
      await api(`/status/services/${id}`, { method: 'DELETE' });
      setMessage(t('status.removed'));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('status.removeFailed'));
    } finally {
      setBusy(null);
    }
  }

  if (!user) return <p className="body muted">{t('status.signInRequired')}</p>;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1 className="display-lg">{t('status.title')}</h1>
          <p className="body muted">{t('status.lede')}</p>
        </div>
        <div className="cluster">
          <Button variant="secondary" onClick={() => void checkNow()} busy={busy === 'check'}>
            {t('status.checkNow')}
          </Button>
          <Button onClick={() => setShowAdd(true)}>{t('status.add')}</Button>
        </div>
      </header>

      {error ? <Notice tone="bad">{error}</Notice> : null}
      {message ? <Notice tone="ok">{message}</Notice> : null}

      {showAdd ? (
        <FormModal
          title={t('status.add')}
          submitLabel={t('status.addSubmit')}
          onSubmit={() => void addService()}
          onClose={() => setShowAdd(false)}
          busy={busy === 'add'}
          error={error}
          disabled={!name.trim() || !url.trim()}
        >
          <Field label={t('status.name')}>
            {(id) => (
              <Input id={id} value={name} onChange={(event) => setName(event.target.value)} />
            )}
          </Field>
          <Field label={t('status.url')} hint={t('status.urlHint')}>
            {(id) => (
              <Input
                id={id}
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                dir="ltr"
                placeholder="https://example.com/health"
              />
            )}
          </Field>
        </FormModal>
      ) : null}

      {overview === null ? (
        <SkeletonRows rows={3} label={t('status.loading')} />
      ) : (
        <>
          <h2 className="group-title">{t('status.services')}</h2>
          <div className="grid grid--cards">
            {overview.services.map((service) => (
              <Panel key={service.id}>
                <div className="spread" style={{ marginBottom: 'var(--space-2)' }}>
                  <span className="cluster">
                    <span className="row__label">{service.name}</span>
                    {service.kind === 'ws' ? (
                      <Chip tone="info">{t('status.wsChip')}</Chip>
                    ) : null}
                  </span>
                  <Chip tone={service.ok === null ? 'notice' : service.ok ? 'ok' : 'bad'}>
                    {t(
                      service.ok === null
                        ? 'status.unknown'
                        : service.ok
                          ? 'status.ok'
                          : 'status.down',
                    )}
                  </Chip>
                </div>
                <p className="row__id">
                  <bdi>{service.url}</bdi>
                </p>
                {service.ok === false && service.detail ? (
                  <p className="fine-print">
                    {t('status.reason')}: <bdi dir="ltr">{service.detail}</bdi>
                  </p>
                ) : null}
                <p className="fine-print">
                  {service.version ? `v${service.version} · ` : ''}
                  {service.latencyMs !== null ? (
                    <>
                      <bdi>{`${service.latencyMs} ms`}</bdi> ·{' '}
                    </>
                  ) : null}
                  {t('status.uptime')}:{' '}
                  <bdi dir="ltr">
                    {service.uptime24h === null
                      ? t('status.noChecks')
                      : `${Math.round(service.uptime24h * 100)}%`}
                  </bdi>
                </p>
                <Timeline buckets={service.timeline} />
                <ServiceChecks
                  id={service.id}
                  stamp={service.lastCheckedAt}
                  defaultOpen={service.ok === false}
                />
                <div className="cluster" style={{ marginTop: 'var(--space-2)' }}>
                  <Button
                    small
                    variant="tertiary"
                    onClick={() => setRemoving(service)}
                    busy={busy === `remove-${service.id}`}
                  >
                    {t('status.remove')}
                  </Button>
                </div>
              </Panel>
            ))}
          </div>

          <h2 className="group-title">{t('status.nodes')}</h2>
          {overview.seeders.length === 0 ? (
            <Panel>
              <p className="body muted">{t('status.noNodes')}</p>
            </Panel>
          ) : (
            <div className="node-grid">
              {overview.seeders.map((node) => {
                // Same card as the fleet screen, read-only: this page answers
                // "is anything down", the seeders screen answers "what does it hold".
                const metrics: NodeMetric[] = [
                  {
                    label: t('status.version'),
                    value: node.version ? `v${node.version}` : '—',
                  },
                  {
                    label: t('status.headroom'),
                    value: <bdi>{bytes(node.headroomBytes, locale)}</bdi>,
                  },
                ];
                return (
                  <NodeCard
                    key={node.id}
                    title={node.name}
                    href={`/torrents/${node.id}`}
                    url={node.url}
                    statusTone={
                      node.status === 'online'
                        ? 'ok'
                        : node.status === 'offline'
                          ? 'bad'
                          : 'notice'
                    }
                    statusLabel={t(
                      node.status === 'online'
                        ? 'status.ok'
                        : node.status === 'offline'
                          ? 'status.down'
                          : 'status.unknown',
                    )}
                    metrics={metrics}
                  />
                );
              })}
            </div>
          )}

          <h2 className="group-title">{t('status.turns')}</h2>
          <Panel>
            {overview.turns.length === 0 ? (
              <p className="body muted">{t('status.noTurns')}</p>
            ) : (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">{t('status.name')}</th>
                      <th scope="col">{t('status.state')}</th>
                      <th scope="col">{t('status.latency')}</th>
                      <th scope="col">{t('status.uptime')}</th>
                      <th scope="col">24h</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.turns.map((turn) => (
                      <tr key={turn.id}>
                        <td>
                          <span className="row__label">{turn.name}</span>
                          <br />
                          <span className="row__id">{turn.url}</span>
                        </td>
                        <td>
                          <Chip
                            tone={
                              turn.status === 'online'
                                ? 'ok'
                                : turn.status === 'offline'
                                  ? 'bad'
                                  : 'notice'
                            }
                          >
                            {t(
                              turn.status === 'online'
                                ? 'status.ok'
                                : turn.status === 'offline'
                                  ? 'status.down'
                                  : 'status.unknown',
                            )}
                          </Chip>
                        </td>
                        <td className="num">
                          {turn.latencyMs === null ? (
                            '—'
                          ) : (
                            <bdi>{`${turn.latencyMs} ms`}</bdi>
                          )}
                        </td>
                        <td className="num">
                          <bdi dir="ltr">
                            {turn.uptime24h === null
                              ? t('status.noChecks')
                              : `${Math.round(turn.uptime24h * 100)}%`}
                          </bdi>
                        </td>
                        <td>
                          <Timeline buckets={turn.timeline} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
      {removing ? (
        <ConfirmModal
          title={t('status.removeTitle')}
          body={t('status.removeBody')}
          confirmLabel={t('status.removeConfirm')}
          destructive
          busy={busy === `remove-${removing.id}`}
          onClose={() => setRemoving(null)}
          onConfirm={() => {
            void removeService(removing.id);
            setRemoving(null);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * The checks behind the verdict, opened where the red chip is.
 *
 * A separate route would be a page to navigate to for a list nobody edits; the
 * operator asking "since when" is already looking at this card. Loaded on first
 * open because most cards are never inspected, and open by default when the
 * service is down — that is the one moment the history is the answer.
 *
 * `stamp` is the parent's newest `lastCheckedAt`: the page polls every minute and
 * "Check now" re-probes, and the table has to follow. Without it the recovery row
 * — the one the table exists to show — never appears, and a green chip sits above
 * a list whose newest line is the failure.
 */
function ServiceChecks({
  id,
  defaultOpen,
  stamp,
}: {
  id: number;
  defaultOpen: boolean;
  stamp: string | null;
}): ReactElement {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(defaultOpen);
  const [checks, setChecks] = useState<ServiceCheck[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    // A closed card keeps what it had; an open one answers the poll it just saw.
    let live = true;
    setFailed(false);
    api<ServiceCheck[]>(`/status/services/${id}/checks?limit=50`)
      .then((rows) => {
        if (live) setChecks(rows);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, id, stamp]);

  return (
    <div className="stack stack--tight" style={{ marginTop: 'var(--space-2)' }}>
      <div>
        <Button small variant="tertiary" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('status.history')}
        </Button>
      </div>
      {!open ? null : failed ? (
        <Notice tone="bad">{t('status.historyFailed')}</Notice>
      ) : checks === null ? (
        <p className="fine-print">{t('status.loading')}</p>
      ) : checks.length === 0 ? (
        <p className="body muted">{t('status.historyEmpty')}</p>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t('status.checkedAt')}</th>
                <th scope="col">{t('status.state')}</th>
                <th scope="col">{t('status.latency')}</th>
                <th scope="col">{t('status.reason')}</th>
              </tr>
            </thead>
            <tbody>
              {checks.map((check, index) => (
                <tr key={index}>
                  <td className="num">
                    <bdi dir="ltr">{sqliteTime(check.checkedAt)?.toLocaleString(locale) ?? '—'}</bdi>
                  </td>
                  <td>
                    <Chip tone={check.ok ? 'ok' : 'bad'}>
                      {t(check.ok ? 'status.ok' : 'status.down')}
                    </Chip>
                  </td>
                  <td className="num">
                    {check.latencyMs === null ? '—' : <bdi>{`${check.latencyMs} ms`}</bdi>}
                  </td>
                  <td>{check.detail ? <bdi dir="ltr">{check.detail}</bdi> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * 24 hourly buckets, oldest first; an empty hour is a hairline, not a verdict.
 *
 * The current hour is the tallest bar and the strip is captioned at both ends,
 * because the DOM order is the only thing that says "newest" — and RTL flips
 * which edge that lands on. Height carries no value here (colour is the verdict),
 * so the emphasis cannot be mistaken for a reading.
 */
function Timeline({ buckets }: { buckets: (number | null)[] }): ReactElement {
  const { t } = useI18n();
  const last = buckets.length - 1;
  return (
    <div className="timeline-block">
      <div className="timeline" role="img" aria-label={t('status.timeline')}>
        {buckets.map((ratio, index) => (
          <span
            key={index}
            className={index === last ? 'timeline__bar timeline__bar--now' : 'timeline__bar'}
            data-state={
              ratio === null ? 'empty' : ratio >= 1 ? 'up' : ratio > 0 ? 'partial' : 'down'
            }
          />
        ))}
      </div>
      {/* One end is labelled; the raised bar is the other end. The aria-label above
          says in words what the eye reads from the height. */}
      <div className="timeline__ends" aria-hidden="true">
        <span>{t('status.timelineStart')}</span>
      </div>
    </div>
  );
}
