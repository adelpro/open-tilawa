import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactElement } from 'react';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { useI18n, type MessageKey } from '../lib/i18n';
import { Button } from '../components/Button';
import { SiteRebuildNotice } from '../components/SiteRebuildNotice';
import { Icon } from '../components/icons';
import { Field, Input, TextArea } from '../components/Field';
import { Chip, Notice } from '../components/Chip';
import { Panel } from '../components/Panel';
import { SkeletonRows } from '../components/Skeleton';
import { Modal } from '../components/Modal';
import { ConfirmModal } from '../components/ConfirmModal';
import { FormModal } from '../components/FormModal';
import { MultiSelect } from '../components/MultiSelect';
import { bytes } from '../lib/format';
import { isUnclassified, riwayaLabel, riwayaOptions, riwayaValue } from '../lib/riwaya';
import { useSiteStatus } from '../lib/site-status';
import {
  applyProviderRelease,
  folderFromRelease,
  importPayload,
  type ProviderSummary,
} from '../lib/provider-import';
import {
  EMPTY_RECITER_FILTERS,
  NO_PROVIDER,
  filterReciters,
  hasActiveFilters,
  providerChoices,
  toggleProvider,
  type ReciterFilterState,
} from '../lib/reciter-filters';
import type { Seeder } from '../lib/types-seeders';

interface PushNodePlan {
  seederId: number;
  name: string;
  url: string;
  toAdd: { infohash: string; name: string }[];
  present: number;
  skipReason: 'offline' | 'no_credentials' | 'low_space' | 'unreachable' | null;
  detail: string | null;
  /** Reciters the 90 % cap left out of this node. */
  skipped: number;
  capBytes: number | null;
}

interface PushPlan {
  catalogue: number;
  nodes: PushNodePlan[];
  applied?: { seederId: number; added: number; error: string | null }[];
}

type SortKey = 'name' | 'riwaya' | 'size' | 'nodes' | 'swarm' | 'published';

interface ReciterPlacement {
  seederId: number;
  seederName: string;
  state: 'pending' | 'placed' | 'failed';
  error: string | null;
}

interface Reciter {
  id: number;
  name: string;
  nameAr: string | null;
  riwaya: string;
  infohash: string;
  magnet: string;
  fileCount: number;
  sizeBytes: number | null;
  published: boolean;
  createdAt: string;
  /** Where the release came from; null for a torrent entered by hand. */
  provider: 'itqan' | 'mp3quran' | null;
  reciterId: string | null;
  releaseId: string | null;
  variant: string | null;
  timingProvider?: 'itqan' | 'mp3quran' | null;
  timingRelease?: string | null;
  timingEdition?: 'hafs' | 'warsh' | null;
  timingSurahs?: number;
  timingVerified?: boolean;
  timingUpdatedAt?: string | null;
  importState: 'downloading' | 'seeding' | 'failed' | null;
  importProgress: number;
  importError: string | null;
  /** Nodes whose last report says they hold this — observation, not intent. */
  heldBy: { seederId: number; name: string }[];
  /** What we asked of each node, and what came of it. */
  placements: ReciterPlacement[];
  state: 'healthy' | 'unseeded' | 'stale' | 'dormant';
  /** What the swarm says right now: one scrape an hour, from the tracker. */
  swarm: {
    health: 'thin' | 'ok' | 'healthy' | 'unknown';
    seeders: number | null;
    leechers: number | null;
    sampledAt: string | null;
  };
}

interface ProviderOption {
  id: string;
  label: string;
}

interface LinkSuggestion {
  rowId: number;
  name: string;
  nameAr: string | null;
  riwaya: string;
  candidates: (ProviderSummary & { score: number })[];
}

/**
 * The reciter catalogue: who is published, in which riwaya, and the torrent that
 * carries the release. It binds a person to an infohash so the seeders and this
 * page agree on what a reciter's audio actually is.
 */
export function Reciters(): ReactElement {
  const { user } = useSession();
  const { t, locale } = useI18n();
  const [reciters, setReciters] = useState<Reciter[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [addMode, setAddMode] = useState<'manual' | 'provider'>('manual');
  const [providers, setProviders] = useState<ProviderOption[]>([]);
  const [providerId, setProviderId] = useState('itqan');
  const [providerQuery, setProviderQuery] = useState('');
  const [providerResults, setProviderResults] = useState<ProviderSummary[] | null>(null);
  const [providerRelease, setProviderRelease] = useState<ProviderSummary | null>(null);
  const [providerBusy, setProviderBusy] = useState(false);
  const [providerError, setProviderError] = useState<string | null>(null);
  const [newFolder, setNewFolder] = useState('');
  const [newSeederIds, setNewSeederIds] = useState<number[]>([]);
  const [newPublish, setNewPublish] = useState(true);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkRows, setLinkRows] = useState<LinkSuggestion[] | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  // Unclassified is the honest default: a reading is a fact about the recording,
  // not something to assume (see docs: "Riwaya is data, not a default").
  const [newRiwaya, setNewRiwaya] = useState('unknown');
  const [newInfohash, setNewInfohash] = useState('');
  const [newMagnet, setNewMagnet] = useState('');
  const [newFileCount, setNewFileCount] = useState('114');
  const [newSizeGb, setNewSizeGb] = useState('');
  const [editing, setEditing] = useState<Reciter | null>(null);
  const [editName, setEditName] = useState('');
  const [editNameAr, setEditNameAr] = useState('');
  const [editRiwaya, setEditRiwaya] = useState('');
  const [editInfohash, setEditInfohash] = useState('');
  const [editMagnet, setEditMagnet] = useState('');
  const [editSizeGb, setEditSizeGb] = useState('');
  const [editPublished, setEditPublished] = useState(true);
  const [editProvider, setEditProvider] = useState('');
  const [editReciterId, setEditReciterId] = useState('');
  const [editReleaseId, setEditReleaseId] = useState('');
  const [deleting, setDeleting] = useState<Reciter | null>(null);
  /** Nodes to purge when deleting: unticked unless the operator asks. */
  const [purgeIds, setPurgeIds] = useState<number[]>([]);
  /** The reciter whose placement panel is open, by id so a reload refreshes it. */
  const [placingId, setPlacingId] = useState<number | null>(null);
  const [placementBusy, setPlacementBusy] = useState<number | null>(null);
  /** Column order. Clicking the active column flips it rather than resetting. */
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'name',
    dir: 'asc',
  });
  const [confirmPush, setConfirmPush] = useState<PushPlan | null>(null);
  /**
   * Which half of the catalogue is on screen, and what narrows it. The scope
   * defaults to published: those are the reciters the site offers, and the
   * nineteen drafts made the table read as two dozen releases when three are
   * live. The three filters share an object because they narrow the same list
   * and are cleared together.
   */
  const [filters, setFilters] = useState<ReciterFilterState>(EMPTY_RECITER_FILTERS);
  const [nodes, setNodes] = useState<Seeder[] | null>(null);
  const [fetchNode, setFetchNode] = useState<number | null>(null);
  const [trackersOpen, setTrackersOpen] = useState(false);
  const [trackersText, setTrackersText] = useState('');
  const [pushing, setPushing] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [plan, setPlan] = useState<PushPlan | null>(null);
  const [pushBusy, setPushBusy] = useState<string | null>(null);
  // The catalogue array is the version: every save, publish, delete or import
  // completion replaces it, and the drift check follows. Nothing is cached here —
  // the deployed manifest is the server's answer, not this screen's.
  const { status: siteStatus, refresh: refreshSite } = useSiteStatus(Boolean(user), reciters);

  const load = useCallback(async () => {
    setError(null);
    try {
      setReciters(await api<Reciter[]>('/reciters'));
    } catch (caught) {
      setReciters([]);
      setError(caught instanceof Error ? caught.message : t('reciters.loadFailed'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let live = true;
    api<Seeder[]>('/seeders')
      .then((rows) => {
        if (!live) return;
        setNodes(rows);
        setFetchNode(
          (current) => current ?? rows.find((row) => row.hasCredentials)?.id ?? rows[0]?.id ?? null,
        );
        // The import defaults to every node, so a release is seeded fleet-wide
        // unless the operator deliberately narrows it.
        setNewSeederIds(rows.map((row) => row.id));
      })
      .catch(() => {
        if (live) setNodes([]);
      });
    return () => {
      live = false;
    };
  }, []);

  async function add(): Promise<void> {
    if (!newName.trim() || !newInfohash.trim()) return;
    setBusy('add');
    setError(null);
    try {
      await api('/reciters', {
        method: 'POST',
        body: {
          name: newName.trim(),
          nameAr: newNameAr.trim() || null,
          riwaya: newRiwaya,
          infohash: newInfohash.trim(),
          magnet: newMagnet.trim(),
          fileCount: Number(newFileCount) || 0,
          sizeBytes: newSizeGb.trim() ? Math.round(Number(newSizeGb) * 1024 ** 3) : null,
          published: newPublish,
        },
      });
      setNewName('');
      setNewNameAr('');
      setNewInfohash('');
      setNewMagnet('');
      setNewFileCount('114');
      setNewSizeGb('');
      setShowAdd(false);
      setMessage(t('reciters.added'));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.addFailed'));
    } finally {
      setBusy(null);
    }
  }

  function startEdit(reciter: Reciter): void {
    setEditing(reciter);
    setEditName(reciter.name);
    setEditNameAr(reciter.nameAr ?? '');
    setEditRiwaya(riwayaValue(reciter.riwaya));
    setEditInfohash(reciter.infohash);
    setEditMagnet(reciter.magnet);
    setEditSizeGb(reciter.sizeBytes === null ? '' : (reciter.sizeBytes / 1024 ** 3).toFixed(2));
    setEditPublished(reciter.published);
    setEditProvider(reciter.provider ?? '');
    setEditReciterId(reciter.reciterId ?? '');
    setEditReleaseId(reciter.releaseId ?? '');
    setError(null);
  }

  async function saveEdit(): Promise<void> {
    if (!editing) return;
    setBusy('edit');
    setError(null);
    try {
      await api(`/reciters/${editing.id}`, {
        method: 'PATCH',
        body: {
          name: editName.trim(),
          nameAr: editNameAr.trim() || null,
          riwaya: editRiwaya,
          infohash: editInfohash.trim(),
          magnet: editMagnet.trim(),
          sizeBytes: editSizeGb.trim() ? Math.round(Number(editSizeGb) * 1024 ** 3) : null,
          published: editPublished,
          provider: editProvider || null,
          reciterId: editReciterId.trim() || null,
          releaseId: editReleaseId.trim() || null,
        },
      });
      setEditing(null);
      setMessage(t('reciters.updated'));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.updateFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function openTrackers(): Promise<void> {
    setTrackersOpen(true);
    setError(null);
    setBusy('trackers');
    try {
      const { trackers } = await api<{ trackers: string[] }>('/settings/trackers');
      setTrackersText(trackers.join('\n'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.trackersFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function saveTrackers(): Promise<void> {
    setBusy('trackers');
    setError(null);
    try {
      const result = await api<{ trackers: string[]; rewritten: number }>('/settings/trackers', {
        method: 'PUT',
        body: {
          trackers: trackersText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
        },
      });
      setTrackersOpen(false);
      setMessage(t('reciters.trackersSaved', { count: String(result.rewritten) }));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.trackersFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function openPush(): Promise<void> {
    setPushing(true);
    setPlan(null);
    setPushBusy('load');
    setError(null);
    try {
      const rows = await api<Seeder[]>('/seeders');
      setNodes(rows);
      setSelected(
        rows.filter((row) => row.hasCredentials && row.status !== 'offline').map((row) => row.id),
      );
    } catch (caught) {
      setNodes([]);
      setError(caught instanceof Error ? caught.message : t('reciters.pushFailed'));
    } finally {
      setPushBusy(null);
    }
  }

  async function previewPush(): Promise<void> {
    setPushBusy('plan');
    setError(null);
    try {
      setPlan(
        await api<PushPlan>('/reciters/push/plan', { method: 'POST', body: { nodeIds: selected } }),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.pushFailed'));
    } finally {
      setPushBusy(null);
    }
  }

  /**
   * A push writes to every node at once. It asks first, with the numbers the
   * plan already computed: how many reciters move, and how many the 90 % cap
   * will leave behind.
   */
  async function requestPush(): Promise<void> {
    setPushBusy('plan');
    setError(null);
    try {
      const preview =
        plan ??
        (await api<PushPlan>('/reciters/push/plan', {
          method: 'POST',
          body: { nodeIds: selected },
        }));
      setPlan(preview);
      setConfirmPush(preview);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.pushFailed'));
    } finally {
      setPushBusy(null);
    }
  }

  async function applyPush(): Promise<void> {
    setConfirmPush(null);
    setPushBusy('apply');
    setError(null);
    try {
      const result = await api<PushPlan>('/reciters/push', {
        method: 'POST',
        body: { nodeIds: selected },
      });
      setPlan(result);
      setMessage(t('reciters.pushDone'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.pushFailed'));
    } finally {
      setPushBusy(null);
    }
  }

  const counts = useMemo(() => {
    const rows = reciters ?? [];
    const published = rows.filter((row) => row.published).length;
    return { published, drafts: rows.length - published, all: rows.length };
  }, [reciters]);

  /** Every riwaya actually present, so the list never offers an empty filter. */
  const riwayas = useMemo(
    () => [...new Set((reciters ?? []).map((row) => row.riwaya))].sort(),
    [reciters],
  );

  /** The sources that hold a row, labelled the way the API labels them. */
  const providerOptions = useMemo(
    () => providerChoices(reciters ?? [], providers),
    [reciters, providers],
  );

  /** A hand-entered row exists, so "no provider" is a real answer, not a dead end. */
  const hasUnprovided = useMemo(
    () => (reciters ?? []).some((row) => row.provider === null),
    [reciters],
  );

  /**
   * The sources offered as toggles: the ones holding a row, plus any id still
   * selected from before a reload so a stale choice can be taken back off.
   */
  const providerFilterOptions = useMemo(() => {
    const options = [...providerOptions];
    for (const id of filters.providers) {
      if (id === NO_PROVIDER) continue;
      if (!options.some((provider) => provider.id === id)) options.push({ id, label: id });
    }
    if (hasUnprovided || filters.providers.includes(NO_PROVIDER)) {
      options.push({ id: NO_PROVIDER, label: t('reciters.noProvider') });
    }
    return options;
  }, [providerOptions, filters.providers, hasUnprovided, t]);

  /** The closed control: every source, the one chosen, or how many are chosen. */
  const providerSummary = useMemo(() => {
    if (filters.providers.length === 0) return t('reciters.allProviders');
    if (filters.providers.length === 1) {
      const id = filters.providers[0];
      return providerFilterOptions.find((provider) => provider.id === id)?.label ?? id;
    }
    return t('reciters.providerCount', { count: String(filters.providers.length) });
  }, [filters.providers, providerFilterOptions, t]);

  const filtered = hasActiveFilters(filters);

  const sorted = useMemo(() => {
    const rows = filterReciters(reciters ?? [], filters);
    const dir = sort.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      switch (sort.key) {
        case 'riwaya':
          return a.riwaya.localeCompare(b.riwaya) * dir;
        case 'size':
          return ((a.sizeBytes ?? 0) - (b.sizeBytes ?? 0)) * dir;
        case 'nodes':
          return (a.heldBy.length - b.heldBy.length) * dir;
        case 'swarm': {
          // Ascending puts "nobody seeds it" first, which is the point of the
          // column. An unsampled row is not a zero: it sorts last either way, so
          // the eye never lands on "unknown" as if it were an alarm.
          const left = a.swarm?.seeders ?? null;
          const right = b.swarm?.seeders ?? null;
          if (left === right) return 0;
          if (left === null) return 1;
          if (right === null) return -1;
          return (left - right) * dir;
        }
        case 'published':
          return (Number(a.published) - Number(b.published)) * dir;
        default:
          return (a.nameAr ?? a.name).localeCompare(b.nameAr ?? b.name, locale) * dir;
      }
    });
    return rows;
  }, [reciters, filters, sort, locale]);

  /** Narrowing the list is not the same as changing which half it shows. */
  function clearFilters(): void {
    setFilters((current) => ({ ...current, query: '', riwaya: '', providers: [] }));
  }

  function toggleSort(key: SortKey): void {
    setSort((current) =>
      current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    );
  }

  /**
   * A sortable column header. `aria-sort` is what tells a screen reader the
   * table is ordered, so the arrow is decoration and the attribute is the fact.
   */
  const sortHeader = (label: string, key: SortKey): ReactElement => {
    const active = sort.key === key;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button type="button" className="th-sort" onClick={() => toggleSort(key)}>
          {label}
          {active ? <Icon name={sort.dir === 'asc' ? 'up' : 'down'} /> : null}
        </button>
      </th>
    );
  };

  const placing = (reciters ?? []).find((row) => row.id === placingId) ?? null;

  /**
   * Place or unplace one reciter on one node.
   *
   * Unplacing stops seeding and keeps the files: the volume is also the HTTP
   * source, so removing a torrent here must not delete what /media serves.
   */
  async function togglePlacement(seederId: number, active: boolean): Promise<void> {
    if (!placing) return;
    setPlacementBusy(seederId);
    setError(null);
    try {
      if (active) {
        await api(`/reciters/${placing.id}/place`, {
          method: 'POST',
          body: { seederIds: [seederId] },
        });
      } else {
        await api(`/reciters/${placing.id}/place/${seederId}`, { method: 'DELETE' });
      }
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.placeFailed'));
    } finally {
      setPlacementBusy(null);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleting) return;
    setBusy('delete');
    setError(null);
    try {
      const purge = purgeIds.length > 0 ? `?purge=${purgeIds.join(',')}` : '';
      await api(`/reciters/${deleting.id}${purge}`, { method: 'DELETE' });
      setMessage(purgeIds.length > 0 ? t('reciters.removedEverywhere') : t('reciters.removed'));
      setDeleting(null);
      setPurgeIds([]);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.removeFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function fetchMetadata(target: 'add' | 'edit' = 'add'): Promise<void> {
    const sourceMagnet = (target === 'edit' ? editMagnet : newMagnet).trim();
    if (fetchNode === null || !sourceMagnet) return;
    setBusy('fetch');
    setError(null);
    try {
      const info = await api<{
        name: string;
        infoHash: string;
        size: number;
        files: number;
        magnet: string;
      }>(`/seeders/${fetchNode}/metadata`, { method: 'POST', body: { magnet: sourceMagnet } });
      if (target === 'edit') {
        if (!editName.trim()) setEditName(info.name);
        setEditInfohash(info.infoHash);
        setEditMagnet(info.magnet);
        setEditSizeGb((info.size / 1024 ** 3).toFixed(2));
      } else {
        setNewName(info.name);
        setNewInfohash(info.infoHash);
        setNewMagnet(info.magnet);
        setNewFileCount(String(info.files));
        setNewSizeGb((info.size / 1024 ** 3).toFixed(2));
      }
      setMessage(t('reciters.fetched'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.fetchFailed'));
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    let live = true;
    api<{ providers: ProviderOption[] }>('/providers')
      .then((body) => {
        if (live) setProviders(body.providers ?? []);
      })
      .catch(() => {
        if (live) setProviders([]);
      });
    return () => {
      live = false;
    };
  }, []);

  async function searchProvider(): Promise<void> {
    setProviderBusy(true);
    setProviderError(null);
    try {
      const body = await api<{ results: ProviderSummary[] }>(
        `/providers/${providerId}/search?q=${encodeURIComponent(providerQuery.trim())}`,
      );
      setProviderResults(body.results ?? []);
    } catch (caught) {
      setProviderResults([]);
      setProviderError(
        caught instanceof Error ? caught.message : t('reciters.providerSearchFailed'),
      );
    } finally {
      setProviderBusy(false);
    }
  }

  function chooseRelease(release: ProviderSummary): void {
    const filled = applyProviderRelease(release);
    setProviderRelease(release);
    setNewName(filled.name);
    setNewNameAr(filled.nameAr);
    setNewRiwaya(filled.riwaya);
    setNewFileCount(filled.fileCount);
    setNewSizeGb(filled.sizeGb);
    setNewFolder(folderFromRelease(release));
    if (newSeederIds.length === 0) {
      setNewSeederIds((nodes ?? []).map((node) => node.id));
    }
  }

  function providerBody(release: ProviderSummary) {
    return {
      name: newName.trim() || release.name,
      nameAr: newNameAr.trim() || null,
      riwaya: newRiwaya,
      infohash: '',
      magnet: '',
      fileCount: Number(newFileCount) || release.surahCount,
      sizeBytes: newSizeGb.trim() ? Math.round(Number(newSizeGb) * 1024 ** 3) : release.sizeBytes,
      published: false,
      provider: release.provider,
      reciterId: release.reciterId,
      releaseId: release.releaseId,
      variant: release.variant,
    };
  }

  async function saveProviderDraft(): Promise<void> {
    if (!providerRelease) return;
    setBusy('add');
    setError(null);
    setProviderError(null);
    try {
      await api('/reciters', { method: 'POST', body: providerBody(providerRelease) });
      setShowAdd(false);
      setMessage(t('reciters.draftSaved'));
      await load();
    } catch (caught) {
      setProviderError(caught instanceof Error ? caught.message : t('reciters.addFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function importFromProvider(): Promise<void> {
    if (!providerRelease || newSeederIds.length === 0) return;
    setBusy('add');
    setError(null);
    setProviderError(null);
    try {
      await api('/reciters/import-release', {
        method: 'POST',
        body: importPayload(
          providerRelease,
          newFolder.trim() || folderFromRelease(providerRelease),
          newSeederIds,
          newPublish,
        ),
      });
      setShowAdd(false);
      setMessage(t('reciters.importStarted'));
      await load();
    } catch (caught) {
      setProviderError(caught instanceof Error ? caught.message : t('reciters.importFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function openLinkSuggestions(): Promise<void> {
    setLinkOpen(true);
    setLinkBusy(true);
    setLinkRows(null);
    setError(null);
    try {
      const body = await api<{ rows: LinkSuggestion[] }>('/reciters/link-suggestions');
      setLinkRows(body.rows ?? []);
    } catch (caught) {
      setLinkRows([]);
      setError(caught instanceof Error ? caught.message : t('reciters.linkFailed'));
    } finally {
      setLinkBusy(false);
    }
  }

  async function syncTimings(id: number): Promise<void> {
    setBusy(`timings-${id}`);
    setError(null);
    try {
      const result = await api<{ surahsWritten: number; verified: boolean; verifyMessage: string }>(
        `/reciters/${id}/sync-timings`,
        { method: 'POST', body: {} },
      );
      setMessage(
        result.verified
          ? t('reciters.timingsSynced', { count: String(result.surahsWritten) })
          : t('reciters.timingsMismatch', { detail: result.verifyMessage }),
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.timingsFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function retryImport(id: number): Promise<void> {
    setBusy(`retry-${id}`);
    setError(null);
    try {
      await api(`/reciters/${id}/import/retry`, { method: 'POST' });
      setMessage(t('reciters.importStarted'));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.importFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function cancelImport(id: number): Promise<void> {
    setBusy(`cancel-${id}`);
    setError(null);
    try {
      await api(`/reciters/${id}/import`, { method: 'DELETE' });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.importFailed'));
    } finally {
      setBusy(null);
    }
  }

  async function applyLink(row: LinkSuggestion, candidate: ProviderSummary): Promise<void> {
    setLinkBusy(true);
    setError(null);
    try {
      await api('/reciters/link', {
        method: 'POST',
        body: {
          rowId: row.rowId,
          provider: candidate.provider,
          reciterId: candidate.reciterId,
          releaseId: candidate.releaseId,
          variant: candidate.variant,
        },
      });
      setLinkRows((rows) => (rows ?? []).filter((entry) => entry.rowId !== row.rowId));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('reciters.linkFailed'));
    } finally {
      setLinkBusy(false);
    }
  }

  function providerLabel(id: string | null): string | null {
    if (!id) return null;
    return providers.find((provider) => provider.id === id)?.label ?? id;
  }

  if (!user) return <p className="body muted">{t('reciters.signInRequired')}</p>;

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <h1 className="display-lg">{t('reciters.title')}</h1>
          <p className="body muted">{t('reciters.lede')}</p>
        </div>
        <div className="cluster">
          <Button variant="tertiary" onClick={() => void openTrackers()} busy={busy === 'trackers'}>
            {t('reciters.trackers')}
          </Button>
          <Button
            variant="tertiary"
            onClick={() => void openLinkSuggestions()}
            busy={linkBusy && linkOpen}
          >
            {t('reciters.linkExisting')}
          </Button>
          <Button variant="secondary" onClick={() => void openPush()} busy={pushBusy === 'load'}>
            {t('reciters.push')}
          </Button>
          <Button icon={<Icon name="plus" />} onClick={() => setShowAdd(true)}>
            {t('reciters.add')}
          </Button>
        </div>
      </header>

      {error ? <Notice tone="bad">{error}</Notice> : null}
      {message ? <Notice tone="ok">{message}</Notice> : null}
      <SiteRebuildNotice status={siteStatus} onRefresh={refreshSite} />

      {editing ? (
        <FormModal
          title={`${t('reciters.editTitle')} — ${editing.name}`}
          submitLabel={t('common.save')}
          onSubmit={() => void saveEdit()}
          onClose={() => setEditing(null)}
          busy={busy === 'edit'}
          error={error}
        >
            <Field label={t('reciters.nameAr')} hint={t('reciters.nameArHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editNameAr}
                  onChange={(event) => setEditNameAr(event.target.value)}
                  dir="rtl"
                  placeholder="ماهر المعيقلي"
                />
              )}
            </Field>
            <Field label={t('reciters.name')} hint={t('reciters.nameHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  dir="ltr"
                />
              )}
            </Field>
            <Field label={t('reciters.riwaya')} hint={t('reciters.riwayaHint')}>
              {(id) => (
                <select
                  id={id}
                  className="field__select"
                  value={editRiwaya}
                  onChange={(event) => setEditRiwaya(event.target.value)}
                >
                  {riwayaOptions(editRiwaya).map((option) => (
                    <option key={option.value} value={option.value}>
                      {locale === 'ar' ? option.ar : option.en}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t('reciters.provider')} hint={t('reciters.providerHint')}>
              {(id) => (
                <select
                  id={id}
                  className="field__select"
                  value={editProvider}
                  disabled={Boolean(editing.importState)}
                  onChange={(event) => {
                    setEditProvider(event.target.value);
                    if (!event.target.value) {
                      setEditReciterId('');
                      setEditReleaseId('');
                    }
                  }}
                >
                  <option value="">—</option>
                  {providers.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label={t('reciters.reciterId')} hint={t('reciters.reciterIdHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editReciterId}
                  disabled={Boolean(editing.importState)}
                  onChange={(event) => setEditReciterId(event.target.value)}
                />
              )}
            </Field>
            <Field label={t('reciters.releaseId')} hint={t('reciters.releaseIdHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editReleaseId}
                  disabled={Boolean(editing.importState)}
                  onChange={(event) => setEditReleaseId(event.target.value)}
                />
              )}
            </Field>
            <Field label={t('reciters.infohash')} hint={t('reciters.infohashHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editInfohash}
                  onChange={(event) => setEditInfohash(event.target.value)}
                  dir="ltr"
                />
              )}
            </Field>
            <Field label={t('reciters.magnet')} hint={t('reciters.magnetHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editMagnet}
                  onChange={(event) => setEditMagnet(event.target.value)}
                  dir="ltr"
                  placeholder="magnet:?xt=urn:btih:…"
                />
              )}
            </Field>
            <div className="cluster cluster--end">
              <Button
                variant="secondary"
                small
                onClick={() => void fetchMetadata('edit')}
                busy={busy === 'fetch'}
                disabled={!editMagnet.trim() || fetchNode === null}
              >
                {t('reciters.fetch')}
              </Button>
              {nodes && nodes.length > 0 ? (
                <select
                  className="field__select field__select--auto"
                  aria-label={t('reciters.fetchNode')}
                  value={fetchNode ?? ''}
                  onChange={(event) => setFetchNode(Number(event.target.value))}
                >
                  {nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            <Field label={t('reciters.size')} hint={t('reciters.sizeHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={editSizeGb}
                  onChange={(event) => setEditSizeGb(event.target.value)}
                  inputMode="decimal"
                />
              )}
            </Field>
            <label className="cluster" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={editPublished}
                onChange={(event) => setEditPublished(event.target.checked)}
              />
              <span>
                {t('reciters.published')}
                <span className="row__meta"> — {t('reciters.publishedHint')}</span>
              </span>
            </label>
        </FormModal>
      ) : null}

      {pushing ? (
        <Panel tone="parchment">
          <h2 className="group-title">{t('reciters.pushTitle')}</h2>
          <p className="body muted">{t('reciters.pushLede')}</p>
          {nodes === null ? (
            <SkeletonRows rows={2} label={t('reciters.loading')} />
          ) : nodes.length === 0 ? (
            <p className="body muted">{t('torrents.noSeeders')}</p>
          ) : (
            <div className="stack">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">{t('reciters.pushNode')}</th>
                    <th scope="col">{t('seeders.statusHeading')}</th>
                    <th scope="col">{t('reciters.pushFree')}</th>
                  </tr>
                </thead>
                <tbody>
                  {nodes.map((node) => (
                    <tr key={node.id}>
                      <td>
                        <label className="cluster" style={{ cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={selected.includes(node.id)}
                            onChange={(event) =>
                              setSelected((current) =>
                                event.target.checked
                                  ? [...current, node.id]
                                  : current.filter((id) => id !== node.id),
                              )
                            }
                          />
                          <span className="row__label">{node.name}</span>
                        </label>
                        <br />
                        <span className="row__id">{node.url}</span>
                      </td>
                      <td>
                        <Chip tone={node.status === 'online' ? 'ok' : 'notice'}>
                          {t(
                            node.status === 'online'
                              ? 'seeders.statusOnline'
                              : 'seeders.statusOffline',
                          )}
                        </Chip>
                      </td>
                      <td className="num">
                        <bdi dir="ltr">{bytes(node.freeBytes, locale)}</bdi>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {plan ? (
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">{t('reciters.pushNode')}</th>
                      <th scope="col">{t('reciters.pushPlan')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.nodes.map((node) => {
                      const applied = plan.applied?.find(
                        (entry) => entry.seederId === node.seederId,
                      );
                      return (
                        <tr key={`plan-${node.seederId}`}>
                          <td>{node.name}</td>
                          <td>
                            {node.skipReason
                              ? t(`reciters.skip.${node.skipReason}` as MessageKey)
                              : applied
                                ? t('reciters.pushAdded', { count: String(applied.added) })
                                : t('reciters.pushToAdd', { count: String(node.toAdd.length) })}
                            {node.detail ? ` — ${node.detail}` : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : null}

              <div className="cluster">
                <Button
                  variant="secondary"
                  onClick={() => void previewPush()}
                  busy={pushBusy === 'plan'}
                  disabled={selected.length === 0}
                >
                  {t('reciters.pushPreview')}
                </Button>
                <Button
                  onClick={() => void requestPush()}
                  busy={pushBusy === 'apply'}
                  disabled={!plan || selected.length === 0}
                >
                  {t('reciters.pushApply')}
                </Button>
                <Button variant="tertiary" onClick={() => setPushing(false)}>
                  {t('reciters.pushClose')}
                </Button>
              </div>
            </div>
          )}
        </Panel>
      ) : null}

      {linkOpen ? (
        <Modal title={t('reciters.linkTitle')} onClose={() => setLinkOpen(false)}>
          <div className="stack">
            <p className="body muted">{t('reciters.linkLede')}</p>
            {linkBusy && linkRows === null ? (
              <SkeletonRows rows={3} label={t('reciters.loading')} />
            ) : null}
            {linkRows && linkRows.length === 0 ? (
              <p className="body muted">{t('reciters.linkNone')}</p>
            ) : null}
            {(linkRows ?? []).map((row) => (
              <Panel key={row.rowId}>
                <p className="body">
                  <strong>{row.nameAr ?? row.name}</strong>{' '}
                  <Chip tone={isUnclassified(row.riwaya) ? 'notice' : 'info'}>
                    {riwayaLabel(row.riwaya, locale)}
                  </Chip>
                </p>
                {row.candidates.length === 0 ? (
                  <>
                    <p className="body muted">{t('reciters.linkNoMatch')}</p>
                    <p className="row__meta">{t('reciters.linkNoMatchHint')}</p>
                  </>
                ) : (
                  row.candidates.map((candidate) => (
                    <div
                      className="spread"
                      key={`${row.rowId}-${candidate.provider}-${candidate.reciterId}-${candidate.releaseId}-${candidate.variant}`}
                    >
                      <span className="body">
                        {candidate.nameAr ?? candidate.name} —{' '}
                        {riwayaLabel(candidate.riwaya, locale)}
                        {candidate.style
                          ? ` · ${
                              candidate.style === 'Mujawwad'
                                ? t('reciters.mujawwad')
                                : t('reciters.murattal')
                            }`
                          : ''}{' '}
                        · {providerLabel(candidate.provider)}
                      </span>
                      <Button
                        small
                        variant="secondary"
                        busy={linkBusy}
                        onClick={() => void applyLink(row, candidate)}
                      >
                        {t('reciters.linkApply')}
                      </Button>
                    </div>
                  ))
                )}
              </Panel>
            ))}
          </div>
        </Modal>
      ) : null}

      {showAdd ? (
        <FormModal
          title={t('reciters.add')}
          submitLabel={addMode === 'provider' ? t('reciters.importStart') : t('reciters.addSubmit')}
          onSubmit={() => void (addMode === 'provider' ? importFromProvider() : add())}
          onClose={() => setShowAdd(false)}
          busy={busy === 'add'}
          error={error}
          extra={
            addMode === 'provider' ? (
              <Button
                variant="tertiary"
                small
                onClick={() => void saveProviderDraft()}
                busy={busy === 'add'}
              >
                {t('reciters.saveDraft')}
              </Button>
            ) : null
          }
          disabled={
            addMode === 'manual'
              ? !newName.trim() || !newInfohash.trim()
              : !providerRelease || newSeederIds.length === 0 || !newFolder.trim()
          }
        >
            <div>
              <div className="segmented" role="group" aria-label={t('reciters.addMode')}>
                <button
                  type="button"
                  className="segmented__item"
                  aria-pressed={addMode === 'manual'}
                  onClick={() => setAddMode('manual')}
                >
                  {t('reciters.modeManual')}
                </button>
                <button
                  type="button"
                  className="segmented__item"
                  aria-pressed={addMode === 'provider'}
                  onClick={() => setAddMode('provider')}
                >
                  {t('reciters.modeProvider')}
                </button>
              </div>
            </div>

            {addMode === 'provider' ? (
              <>
                {providers.length === 0 ? (
                  <Notice tone="bad">{t('reciters.providersUnavailable')}</Notice>
                ) : (
                  <Field label={t('reciters.provider')}>
                    {(id) => (
                      <select
                        id={id}
                        className="field__select"
                        value={providerId}
                        onChange={(event) => {
                          setProviderId(event.target.value);
                          setProviderResults(null);
                          setProviderRelease(null);
                        }}
                      >
                        {providers.map((provider) => (
                          <option key={provider.id} value={provider.id}>
                            {provider.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                )}
                <div className="cluster">
                  <Input
                    aria-label={t('reciters.providerSearch')}
                    value={providerQuery}
                    onChange={(event) => setProviderQuery(event.target.value)}
                    placeholder={t('reciters.providerSearch')}
                  />
                  <Button
                    small
                    variant="secondary"
                    onClick={() => void searchProvider()}
                    busy={providerBusy}
                  >
                    {t('reciters.search')}
                  </Button>
                </div>
                {providerError ? <Notice tone="bad">{providerError}</Notice> : null}
                {providerResults === null ? null : providerResults.length === 0 ? (
                  <p className="body muted">{t('reciters.noProviderResults')}</p>
                ) : (
                  <Field label={t('reciters.providerResults')}>
                    {(id) => (
                      <select
                        id={id}
                        className="field__select"
                        value={
                          providerRelease
                            ? String(
                                providerResults.findIndex(
                                  (row) =>
                                    row.provider === providerRelease.provider &&
                                    row.reciterId === providerRelease.reciterId &&
                                    row.releaseId === providerRelease.releaseId &&
                                    row.variant === providerRelease.variant,
                                ),
                              )
                            : ''
                        }
                        onChange={(event) => {
                          const row = providerResults[Number(event.target.value)];
                          if (row) chooseRelease(row);
                        }}
                      >
                        <option value="">—</option>
                        {providerResults.map((row, index) => (
                          <option
                            key={`${row.provider}-${row.reciterId}-${row.releaseId}-${row.variant}`}
                            value={index}
                          >
                            {row.nameAr ?? row.name} — {riwayaLabel(row.riwaya, locale)}
                            {row.style
                              ? ` · ${t(
                                  row.style === 'Mujawwad'
                                    ? 'reciters.mujawwad'
                                    : 'reciters.murattal',
                                )}`
                              : ''}{' '}
                            ({row.surahCount})
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                )}
                {providerRelease ? (
                  <p className="body muted">
                    {providerRelease.nameAr ?? providerRelease.name} · {providerRelease.provider}{' '}
                    {providerRelease.reciterId}/{providerRelease.releaseId}
                    {providerRelease.style
                      ? ` · ${
                          providerRelease.style === 'Mujawwad'
                            ? t('reciters.mujawwad')
                            : t('reciters.murattal')
                        }`
                      : ''}
                    {providerRelease.variant && providerRelease.variant !== 'default'
                      ? ` · ${providerRelease.variant}`
                      : ''}
                  </p>
                ) : null}
              </>
            ) : null}

            <Field label={t('reciters.name')} hint={t('reciters.nameHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  dir="ltr"
                />
              )}
            </Field>
            <Field label={t('reciters.nameAr')} hint={t('reciters.nameArHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={newNameAr}
                  onChange={(event) => setNewNameAr(event.target.value)}
                  dir="rtl"
                  placeholder="ماهر المعيقلي"
                />
              )}
            </Field>
            <Field label={t('reciters.riwaya')} hint={t('reciters.riwayaHint')}>
              {(id) => (
                <select
                  id={id}
                  className="field__select"
                  value={newRiwaya}
                  onChange={(event) => setNewRiwaya(event.target.value)}
                >
                  {riwayaOptions(newRiwaya).map((option) => (
                    <option key={option.value} value={option.value}>
                      {locale === 'ar' ? option.ar : option.en}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            {addMode === 'manual' ? (
              <>
                <Field label={t('reciters.infohash')} hint={t('reciters.infohashHint')}>
                  {(id) => (
                    <Input
                      id={id}
                      value={newInfohash}
                      onChange={(event) => setNewInfohash(event.target.value)}
                      dir="ltr"
                    />
                  )}
                </Field>
                <Field label={t('reciters.magnet')} hint={t('reciters.magnetHint')}>
                  {(id) => (
                    <Input
                      id={id}
                      value={newMagnet}
                      onChange={(event) => setNewMagnet(event.target.value)}
                      dir="ltr"
                      placeholder="magnet:?xt=urn:btih:…"
                    />
                  )}
                </Field>
                <div className="cluster cluster--end">
                  <Button
                    variant="secondary"
                    small
                    onClick={() => void fetchMetadata('add')}
                    busy={busy === 'fetch'}
                    disabled={!newMagnet.trim() || fetchNode === null}
                  >
                    {t('reciters.fetch')}
                  </Button>
                  {nodes && nodes.length > 0 ? (
                    <select
                      className="field__select field__select--auto"
                      aria-label={t('reciters.fetchNode')}
                      value={fetchNode ?? ''}
                      onChange={(event) => setFetchNode(Number(event.target.value))}
                    >
                      {nodes.map((node) => (
                        <option key={node.id} value={node.id}>
                          {node.name}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <Field label={t('reciters.folder')} hint={t('reciters.folderHint')}>
                  {(id) => (
                    <Input
                      id={id}
                      value={newFolder}
                      onChange={(event) => setNewFolder(event.target.value)}
                      dir="ltr"
                    />
                  )}
                </Field>
                <div className="node-picker" role="group" aria-label={t('reciters.targetNodes')}>
                  <div className="node-picker__head">
                    <span className="row__label">{t('reciters.targetNodes')}</span>
                    <div className="cluster">
                      <Button
                        small
                        variant="tertiary"
                        onClick={() => setNewSeederIds((nodes ?? []).map((node) => node.id))}
                      >
                        {t('reciters.selectAll')}
                      </Button>
                      <Button small variant="tertiary" onClick={() => setNewSeederIds([])}>
                        {t('reciters.selectNone')}
                      </Button>
                    </div>
                  </div>
                  {(nodes ?? []).length === 0 ? (
                    <p className="node-picker__empty">{t('reciters.noNodes')}</p>
                  ) : (
                    (nodes ?? []).map((node) => (
                      <label className="node-picker__row" key={node.id}>
                        <input
                          type="checkbox"
                          checked={newSeederIds.includes(node.id)}
                          onChange={(event) =>
                            setNewSeederIds((current) =>
                              event.target.checked
                                ? [...current, node.id]
                                : current.filter((id) => id !== node.id),
                            )
                          }
                        />
                        <span className="node-picker__name">{node.name}</span>
                        <Chip tone={node.status === 'online' ? 'ok' : 'notice'}>
                          {t(
                            node.status === 'online'
                              ? 'seeders.statusOnline'
                              : 'seeders.statusOffline',
                          )}
                        </Chip>
                        <span className="node-picker__free">
                          {node.freeBytes === null ? '—' : bytes(node.freeBytes, locale)}
                        </span>
                      </label>
                    ))
                  )}
                </div>
                <p className="row__meta">{t('reciters.targetNodesHint')}</p>
              </>
            )}

            <div className="autopublish">
              <label className="cluster">
                <input
                  type="checkbox"
                  checked={newPublish}
                  onChange={(event) => setNewPublish(event.target.checked)}
                />
                <span>{t('reciters.autoPublish')}</span>
              </label>
              <p className="row__meta">{t('reciters.autoPublishHint')}</p>
            </div>

            <Field label={t('reciters.fileCount')}>
              {(id) => (
                <Input
                  id={id}
                  value={newFileCount}
                  onChange={(event) => setNewFileCount(event.target.value)}
                  inputMode="numeric"
                />
              )}
            </Field>
            <Field label={t('reciters.size')} hint={t('reciters.sizeHint')}>
              {(id) => (
                <Input
                  id={id}
                  value={newSizeGb}
                  onChange={(event) => setNewSizeGb(event.target.value)}
                  inputMode="decimal"
                  placeholder="6.5"
                />
              )}
            </Field>
        </FormModal>
      ) : null}

      {reciters === null ? (
        <SkeletonRows rows={3} label={t('reciters.loading')} />
      ) : reciters.length === 0 ? (
        <Panel>
          <p className="body muted">{t('reciters.empty')}</p>
        </Panel>
      ) : (
        <Panel>
          <div className="stack stack--tight" style={{ marginBottom: 'var(--space-3)' }}>
            <div
              className="cluster reciter-filters"
              role="group"
              aria-label={t('reciters.filters')}
            >
              <Input
                type="search"
                className="field__input--toolbar"
                aria-label={t('reciters.searchName')}
                placeholder={t('reciters.searchName')}
                value={filters.query}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, query: event.target.value }))
                }
              />
              <select
                className="field__select field__select--auto"
                aria-label={t('reciters.riwayaFilter')}
                value={filters.riwaya}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, riwaya: event.target.value }))
                }
              >
                <option value="">{t('reciters.allRiwayas')}</option>
                {riwayas.map((row) => (
                  <option key={row} value={row}>
                    {riwayaLabel(row, locale)}
                  </option>
                ))}
                {/* A reading the current rows no longer hold: keep it selected
                    rather than letting the control fall back to "all" silently. */}
                {filters.riwaya !== '' && !riwayas.includes(filters.riwaya) ? (
                  <option value={filters.riwaya}>{riwayaLabel(filters.riwaya, locale)}</option>
                ) : null}
              </select>
              <MultiSelect
                label={t('reciters.provider')}
                summary={providerSummary}
                options={providerFilterOptions}
                selected={filters.providers}
                onToggle={(id) =>
                  setFilters((current) => ({
                    ...current,
                    providers: toggleProvider(current.providers, id),
                  }))
                }
                onClear={() =>
                  setFilters((current) => ({ ...current, providers: [] }))
                }
                clearLabel={t('reciters.clearProviders')}
              />
              {filtered ? (
                <Button small variant="tertiary" onClick={clearFilters}>
                  {t('reciters.clearFilters')}
                </Button>
              ) : null}
            </div>
            <div className="cluster" role="group" aria-label={t('reciters.scope')}>
              <Button
                small
                variant={filters.scope === 'published' ? 'primary' : 'tertiary'}
                onClick={() => setFilters((current) => ({ ...current, scope: 'published' }))}
              >
                {t('reciters.scopePublished', { count: String(counts.published) })}
              </Button>
              <Button
                small
                variant={filters.scope === 'drafts' ? 'primary' : 'tertiary'}
                onClick={() => setFilters((current) => ({ ...current, scope: 'drafts' }))}
              >
                {t('reciters.scopeDrafts', { count: String(counts.drafts) })}
              </Button>
              <Button
                small
                variant={filters.scope === 'all' ? 'primary' : 'tertiary'}
                onClick={() => setFilters((current) => ({ ...current, scope: 'all' }))}
              >
                {t('reciters.scopeAll', { count: String(counts.all) })}
              </Button>
            </div>
          </div>
          <p className="body muted" style={{ marginBottom: 'var(--space-3)' }}>
            {t('reciters.resultCount', {
              shown: String(sorted.length),
              total: String(reciters.length),
            })}
            {' · '}
            {filters.scope === 'published'
              ? t('reciters.scopePublishedHint', { count: String(counts.drafts) })
              : filters.scope === 'drafts'
                ? t('reciters.scopeDraftsHint')
                : t('reciters.scopeAllHint')}
          </p>
          {sorted.length === 0 ? (
            <Notice tone="info">{t('reciters.noMatches')}</Notice>
          ) : (
            <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  {sortHeader(t('reciters.name'), 'name')}
                  {sortHeader(t('reciters.riwaya'), 'riwaya')}
                  <th scope="col">{t('reciters.source')}</th>
                  <th scope="col">{t('reciters.followAlong')}</th>
                  <th scope="col">{t('reciters.infohash')}</th>
                  <th scope="col">{t('reciters.fileCount')}</th>
                  {sortHeader(t('reciters.size'), 'size')}
                  {sortHeader(t('reciters.coverage'), 'nodes')}
                  {sortHeader(t('reciters.swarm'), 'swarm')}
                  <th scope="col">{t('reciters.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((reciter) => (
                  <tr key={reciter.id}>
                    <td>
                      <div className="row__cell">
                        <span className="row__label">{reciter.nameAr ?? reciter.name}</span>
                        {reciter.nameAr ? (
                          <span className="row__id" dir="ltr">
                            {reciter.name}
                          </span>
                        ) : null}
                        {!reciter.published ? (
                          <Chip tone="notice">{t('reciters.hidden')}</Chip>
                        ) : null}
                      </div>
                    </td>
                    <td>
                      <Chip tone={isUnclassified(reciter.riwaya) ? 'notice' : 'info'}>
                        {riwayaLabel(reciter.riwaya, locale)}
                      </Chip>
                    </td>
                    <td>
                      {reciter.provider ? (
                        <div className="stack">
                          <Chip tone="info">{providerLabel(reciter.provider)}</Chip>
                          {reciter.importState ? (
                            <Chip tone={reciter.importState === 'failed' ? 'bad' : 'notice'}>
                              {reciter.importState === 'failed'
                                ? t('reciters.importFailedShort')
                                : t('reciters.importing', {
                                    progress: String(reciter.importProgress),
                                  })}
                            </Chip>
                          ) : null}
                          {reciter.importError ? (
                            <span className="row__meta">{reciter.importError}</span>
                          ) : null}
                          {reciter.importState === 'failed' ? (
                            <Button
                              small
                              variant="tertiary"
                              busy={busy === `retry-${reciter.id}`}
                              onClick={() => void retryImport(reciter.id)}
                            >
                              {t('reciters.retryImport')}
                            </Button>
                          ) : null}
                          {reciter.importState === 'downloading' || reciter.importState === 'seeding' ? (
                            <Button
                              small
                              variant="tertiary"
                              busy={busy === `cancel-${reciter.id}`}
                              onClick={() => void cancelImport(reciter.id)}
                            >
                              {t('reciters.cancelImport')}
                            </Button>
                          ) : null}
                        </div>
                      ) : (
                        <span className="body muted">—</span>
                      )}
                    </td>
                    <td>
                      {(reciter.timingSurahs ?? 0) > 0 && reciter.timingEdition ? (
                        <Chip tone={reciter.timingVerified ? 'ok' : 'bad'}>
                          {reciter.timingVerified
                            ? reciter.timingEdition === 'warsh'
                              ? t('reciters.timingWordWarsh')
                              : t('reciters.timingWordHafs')
                            : t('reciters.timingHashMismatch')}
                        </Chip>
                      ) : (
                        <span className="body muted">{t('reciters.timingNone')}</span>
                      )}
                    </td>
                    <td>
                      {reciter.infohash ? (
                        <span className="row__id" dir="ltr">
                          {reciter.infohash.slice(0, 16)}…
                        </span>
                      ) : (
                        <span className="body muted">{t('reciters.notSeededYet')}</span>
                      )}
                    </td>
                    <td className="num">{reciter.fileCount}</td>
                    <td className="num">
                      {reciter.sizeBytes === null ? (
                        '—'
                      ) : (
                        <bdi dir="ltr">{bytes(reciter.sizeBytes, locale)}</bdi>
                      )}
                    </td>
                    <td>
                      <Chip
                        tone={
                          reciter.state === 'healthy'
                            ? 'ok'
                            : reciter.state === 'unseeded'
                              ? 'notice'
                              : 'info'
                        }
                      >
                        {reciter.state === 'unseeded'
                          ? t('reciters.unseeded')
                          : reciter.state === 'stale'
                            ? t('reciters.stale')
                            : t('reciters.onNodes', { count: String(reciter.heldBy.length) })}
                      </Chip>
                      {reciter.placements.some((p) => p.state === 'pending') ? (
                        <Chip tone="notice">{t('reciters.pending')}</Chip>
                      ) : null}
                    </td>
                    <td>
                      {/* One line, always: a chip that wraps onto the counts reads
                          as "Few2 / 0". The raw pair stays beside the word, and the
                          sample time is one hover away. */}
                      <span className="row__line" title={reciter.swarm?.sampledAt ?? undefined}>
                        <Chip
                          tone={
                            reciter.swarm?.health === 'thin'
                              ? 'notice'
                              : reciter.swarm?.health === 'healthy'
                                ? 'ok'
                                : 'info'
                          }
                        >
                          {reciter.swarm?.health === 'thin'
                            ? t('reciters.swarmThin')
                            : reciter.swarm?.health === 'ok'
                              ? t('reciters.swarmOk')
                              : reciter.swarm?.health === 'healthy'
                                ? t('reciters.swarmHealthy')
                                : '—'}
                        </Chip>
                        {reciter.swarm?.seeders == null ? null : (
                          <span className="row__meta" dir="ltr">
                            {reciter.swarm.seeders} / {reciter.swarm.leechers ?? 0}
                          </span>
                        )}
                      </span>
                    </td>
                    <td>
                      <span className="row__actions">
                        {reciter.provider && reciter.releaseId ? (
                          <Button
                            small
                            variant="tertiary"
                            busy={busy === `timings-${reciter.id}`}
                            onClick={() => void syncTimings(reciter.id)}
                          >
                            {t('reciters.refreshTimings')}
                          </Button>
                        ) : null}
                        <Button small variant="tertiary" onClick={() => setPlacingId(reciter.id)}>
                          {t('reciters.place')}
                        </Button>
                        <Button small variant="tertiary" onClick={() => startEdit(reciter)}>
                          {t('reciters.edit')}
                        </Button>
                        <Button
                          small
                          variant="destructive"
                          onClick={() => {
                            setPurgeIds([]);
                            setDeleting(reciter);
                          }}
                          busy={busy === `remove-${reciter.id}`}
                        >
                          {t('reciters.remove')}
                        </Button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
        </Panel>
      )}
      {trackersOpen ? (
        <Modal title={t('reciters.trackersTitle')} onClose={() => setTrackersOpen(false)}>
          <div className="stack">
            <p className="body muted">{t('reciters.trackersBody')}</p>
            <Field label={t('reciters.trackersLabel')} hint={t('reciters.trackersHint')}>
              {(id) => (
                <TextArea
                  id={id}
                  rows={6}
                  value={trackersText}
                  onChange={(event) => setTrackersText(event.target.value)}
                  placeholder={'wss://tracker.tilawah.cc'}
                />
              )}
            </Field>
            <p className="fine-print">{t('reciters.trackersEffect')}</p>
            <div className="cluster cluster--end">
              <Button variant="tertiary" onClick={() => setTrackersOpen(false)}>
                {t('reciters.cancel')}
              </Button>
              <Button onClick={() => void saveTrackers()} busy={busy === 'trackers'}>
                {t('common.save')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}


      {placing ? (
        <Modal
          title={t('reciters.placeTitle', { name: placing.nameAr ?? placing.name })}
          onClose={() => setPlacingId(null)}
        >
          <div className="stack">
            <p className="body muted">{t('reciters.placeBody')}</p>
            {nodes === null ? (
              <SkeletonRows rows={2} label={t('reciters.loading')} />
            ) : nodes.length === 0 ? (
              <p className="body muted">{t('torrents.noSeeders')}</p>
            ) : (
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">{t('reciters.placeNode')}</th>
                      <th scope="col">{t('reciters.placeFree')}</th>
                      <th scope="col">{t('reciters.placeState')}</th>
                      <th scope="col">{t('reciters.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...nodes]
                      .sort((a, b) => Number(b.pinned) - Number(a.pinned))
                      .map((node) => {
                        const held = placing.heldBy.some((row) => row.seederId === node.id);
                        const placement = placing.placements.find((row) => row.seederId === node.id);
                        // Unknown size is not a reason to refuse; the node enforces the cap itself.
                        const fits =
                          placing.sizeBytes === null ||
                          (node.headroomBytes ?? node.freeBytes ?? 0) >= placing.sizeBytes;
                        return (
                          <tr key={node.id}>
                            <td>
                              <span className="row__label">{node.name}</span>
                              {node.pinned ? <Chip tone="info">{t('seeders.pinned')}</Chip> : null}
                            </td>
                            <td className="num">
                              {node.freeBytes === null ? '—' : bytes(node.freeBytes, locale)}
                            </td>
                            <td>
                              {held ? (
                                <Chip tone="ok">{t('reciters.placePlaced')}</Chip>
                              ) : placement ? (
                                <Chip tone={placement.state === 'failed' ? 'notice' : 'info'}>
                                  {placement.state === 'pending'
                                    ? t('reciters.pending')
                                    : t('reciters.failed')}
                                </Chip>
                              ) : (
                                <Chip tone="info">{t('reciters.placeAbsent')}</Chip>
                              )}
                            </td>
                            <td>
                              <Button
                                small
                                variant={held ? 'destructive' : 'secondary'}
                                busy={placementBusy === node.id}
                                disabled={!held && !fits}
                                title={
                                  fits
                                    ? undefined
                                    : t('reciters.noRoom', {
                                        size:
                                          placing.sizeBytes === null
                                            ? '—'
                                            : bytes(placing.sizeBytes, locale),
                                      })
                                }
                                onClick={() => void togglePlacement(node.id, !held)}
                              >
                                {held ? t('reciters.unplace') : t('reciters.placeAction')}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
            {nodes?.length === 1 ? (
              <p className="body muted">{t('reciters.placeOnlyNode')}</p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {confirmPush ? (
        <ConfirmModal
          title={t('reciters.pushConfirmTitle')}
          body={t('reciters.pushConfirmBody', {
            add: String(confirmPush.nodes.reduce((sum, node) => sum + node.toAdd.length, 0)),
            nodes: String(confirmPush.nodes.filter((node) => node.toAdd.length > 0).length),
            skip: String(confirmPush.nodes.reduce((sum, node) => sum + node.skipped, 0)),
          })}
          confirmLabel={t('reciters.pushApply')}
          busy={pushBusy === 'apply'}
          onClose={() => setConfirmPush(null)}
          onConfirm={() => void applyPush()}
        />
      ) : null}

      {deleting ? (
        <ConfirmModal
          title={t('reciters.deleteTitle')}
          body={t('reciters.deleteBody', { name: deleting.name })}
          confirmLabel={t('reciters.deleteConfirm')}
          destructive
          busy={busy === 'delete'}
          onClose={() => setDeleting(null)}
          onConfirm={() => void confirmDelete()}
        >
          <div className="stack stack--tight">
            <p className="body muted">{t('reciters.deleteNodesHint')}</p>
            {nodes && nodes.length > 0 ? (
              <>
                <label className="cluster" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={purgeIds.length === nodes.length}
                    onChange={(event) =>
                      setPurgeIds(event.target.checked ? nodes.map((node) => node.id) : [])
                    }
                  />
                  {t('reciters.deleteSelectAll')}
                </label>
                {nodes.map((node) => (
                  <label key={node.id} className="cluster" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={purgeIds.includes(node.id)}
                      onChange={(event) =>
                        setPurgeIds((current) =>
                          event.target.checked
                            ? [...current, node.id]
                            : current.filter((id) => id !== node.id),
                        )
                      }
                    />
                    {node.name}
                  </label>
                ))}
              </>
            ) : null}
          </div>
        </ConfirmModal>
      ) : null}
    </div>
  );
}
