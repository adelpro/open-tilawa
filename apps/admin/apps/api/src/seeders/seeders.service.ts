import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import { SQLITE_DB } from '../store/store.module';
import { AuditRepository, isExpired, nextPlacementState, type Db } from '@tilawa-admin/core';
import { TelemetryService } from '../telemetry/telemetry.service';
import { restartSeederService, updateSeederService } from './seeder-update';
import { shouldAutoUpdate } from './auto-update';

/** Seeder admin calls are bounded: a hung seeder must not hang the console. */
const SEEDER_TIMEOUT_MS = 8000;

/**
 * A remote node pulls its own image before it can be recreated, so its update
 * takes longer than the local compose call does. Five minutes is a 300 MB pull
 * on a slow line; beyond that it is a stuck node, not a slow one.
 */
const REMOTE_UPDATE_WAIT_MS = 300_000;

/**
 * A seeder URL must be an http(s) origin. The console makes server-side requests
 * to it, so anything else (file:, gopher:) is a proxy primitive we do not need;
 * private hosts are legitimate here (nodes live inside the operator's network),
 * which is why this validates the scheme rather than the address.
 */
export function assertSeederUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('the seeder URL must be an absolute http:// or https:// URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('the seeder URL must use http:// or https://');
  }
  return raw.replace(/\/$/, '');
}

type BaseSeeder = Omit<
  Seeder,
  'pinned' | 'updateMode' | 'desiredVersion' | 'updating' | 'updateError'
>;

export interface Seeder {
  id: number;
  name: string;
  url: string;
  status: 'online' | 'offline' | 'unknown';
  lastSeen: string | null;
  torrentCount: number;
  peerCount: number;
  uploadSpeed: number;
  downloadSpeed: number;
  /** True when Basic-auth credentials are stored; the password never leaves the API. */
  hasCredentials: boolean;
  /** Seeder release reported by its /health, e.g. "1.2.0". */
  version: string | null;
  /** Build SHA the node was stamped with, when it reports one. */
  sha: string | null;
  /** Disk space on the node's data volume, from its /health. */
  freeBytes: number | null;
  totalBytes: number | null;
  /** Operator cap on this node (0 = unlimited), from its /health. */
  quotaBytes: number | null;
  /** What the node currently holds, by torrent length. */
  usedBytes: number | null;
  /** How much more the node will accept right now (quota and disk combined). */
  headroomBytes: number | null;
  /**
   * The node the console itself runs. Pinned to the top of the fleet because
   * if it is down the site is dead, and recognised by its URL host matching
   * SEEDER_SERVICE rather than by a flag someone has to remember to set.
   */
  pinned: boolean;
  /**
   * The node accepts "update yourself" from the console. Reported by its own
   * /health, so the button exists only where the deployment enabled it.
   */
  selfUpdate: boolean;
  /**
   * Update without asking. Off by default: this is the one path where the console
   * restarts a machine while nobody is looking.
   */
  autoUpdate: boolean;
  /** How this node is updated: compiled from the checkout, or pulled by tag. */
  updateMode: 'build' | 'pull';
  /** The version the operator's source of truth says it should run. */
  desiredVersion: string | null;
  /** True while a software update is running on this host. */
  updating: boolean;
  /** The last update's failure, kept until the next one starts. */
  updateError: string | null;
  /** When the last attempt started (or finished); the retry window reads this. */
  lastUpdateAt: string | null;
}

/** One torrent as the seeder reports it. */
export interface SeederTorrent {
  name: string;
  infoHash: string;
  size: number;
  progress: string;
  peers: number;
  uploadSpeed: number;
  downloadSpeed: number;
  uploaded: number;
  downloaded: number;
  files: number;
  done: boolean;
}

export interface SeederInventory {
  torrents: SeederTorrent[];
  stats: {
    totalTorrents: number;
    totalPeers: number;
    uploadSpeed: number;
    downloadSpeed: number;
  };
}

/**
 * One connected peer, as the node reports it. `address` is already a masked
 * prefix by the time it arrives — the seeder never sends a whole address — and
 * is null when no address could be masked, which is common for a WebRTC peer.
 * Nothing here is stored: this is a snapshot of a swarm, not a record of people.
 */
export interface SeederPeer {
  type: 'web' | 'tcp' | 'other';
  /** `in`/`out` for TCP connections; null when direction is not a port question. */
  direction: 'in' | 'out' | null;
  address: string | null;
  uploadSpeed: number;
  downloadSpeed: number;
  uploaded: number;
  downloaded: number;
}

export interface SeederPeerGroup {
  infoHash: string;
  name: string;
  total: number;
  web: number;
  /** TCP and uTP: the same BitTorrent peer over two socket kinds. */
  tcp: number;
  inbound: number;
  outbound: number;
  /** True when the node holds more peers than the list carries. */
  truncated: boolean;
  peers: SeederPeer[];
}

export interface SeederPeers {
  total: number;
  web: number;
  tcp: number;
  inbound: number;
  outbound: number;
  torrents: SeederPeerGroup[];
}

@Injectable()
export class SeedersService {
  private readonly logger = new Logger(SeedersService.name);
  /**
   * Software updates in flight, keyed by node. Presence is the progress the
   * console shows; the error survives the run so the screen can report it.
   */
  private readonly updates = new Map<number, { running: boolean; error: string | null }>();

  constructor(
    @Inject(SQLITE_DB) private readonly db: Db,
    private readonly config: ConfigService,
    private readonly audit: AuditRepository,
    private readonly telemetry: TelemetryService,
  ) {
    this.ensureSchema();
  }

  /**
   * Schema lives here, not in a migration (the fork's service-managed table
   * pattern): the production database predates the migration history for these
   * tables, and `CREATE TABLE IF NOT EXISTS` would silently skip new columns.
   * Adding each missing column in place is what makes both shapes converge.
   */
  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS seeders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        url TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL DEFAULT 'unknown',
        last_seen TEXT,
        torrent_count INTEGER NOT NULL DEFAULT 0,
        peer_count INTEGER NOT NULL DEFAULT 0,
        upload_speed INTEGER NOT NULL DEFAULT 0,
        download_speed INTEGER NOT NULL DEFAULT 0,
        admin_user TEXT,
        admin_pass TEXT,
        version TEXT,
        sha TEXT,
        free_bytes INTEGER,
        total_bytes INTEGER,
        quota_bytes INTEGER,
        used_bytes INTEGER,
        headroom_bytes INTEGER
      )
    `);
    const cols = (this.db.pragma('table_info(seeders)') as { name: string }[]).map((c) => c.name);
    const add = (column: string, type: string): void => {
      if (!cols.includes(column)) this.db.exec(`ALTER TABLE seeders ADD COLUMN ${column} ${type}`);
    };
    add('admin_user', 'TEXT');
    add('admin_pass', 'TEXT');
    add('version', 'TEXT');
    add('sha', 'TEXT');
    add('free_bytes', 'INTEGER');
    add('total_bytes', 'INTEGER');
    add('quota_bytes', 'INTEGER');
    add('used_bytes', 'INTEGER');
    add('headroom_bytes', 'INTEGER');
    // Update state survives a restart. `updates` below is the live progress; these
    // columns are the record — an error read from memory alone turned a container
    // restart into a false "update recovered" alert.
    add('last_update_running', 'INTEGER NOT NULL DEFAULT 0');
    add('last_update_error', 'TEXT');
    add('last_update_at', 'TEXT');
    // Whether the node itself offers "update yourself" (its /health says so).
    add('self_update', 'INTEGER NOT NULL DEFAULT 0');
    // The operator's switch for unattended updates. Off unless someone turns it on.
    add('auto_update', 'INTEGER NOT NULL DEFAULT 0');
    // Nothing can be running in a process that has just started.
    this.db.exec('UPDATE seeders SET last_update_running = 0');
  }

  list(): Seeder[] {
    return (
      this.db.prepare('SELECT * FROM seeders ORDER BY id').all() as Record<string, unknown>[]
    ).map((row) => this.decorate(mapSeeder(row)));
  }

  get(id: number): Seeder | null {
    const r = this.db.prepare('SELECT * FROM seeders WHERE id = ?').get(id) as
      Record<string, unknown> | undefined;
    return r ? this.decorate(mapSeeder(r)) : null;
  }

  /**
   * Adds the two facts that are not in the row: whether this is the console's
   * own node, and which version the deployment says it should be running.
   */
  private decorate(seeder: BaseSeeder): Seeder {
    const service = this.config.get<string>('SEEDER_SERVICE') ?? 'seeder';
    const mode: 'build' | 'pull' =
      this.config.get<string>('SEEDER_UPDATE_MODE') === 'build' ? 'build' : 'pull';
    return {
      ...seeder,
      pinned: isServiceHost(seeder.url, service),
      updateMode: mode,
      desiredVersion: mode === 'build' ? treeVersion() : tagVersion(imageTag()),
      // The row is authoritative: memory is a faster copy of the same fact.
      updating:
        this.updates.get(seeder.id)?.running ??
        Boolean((seeder as { updateRunning?: boolean }).updateRunning),
      updateError:
        this.updates.get(seeder.id)?.error ??
        (seeder as { updateError?: string | null }).updateError ??
        null,
    };
  }

  add(input: {
    name: string;
    url: string;
    adminUser?: string | null;
    adminPass?: string | null;
  }): Seeder {
    const info = this.db
      .prepare('INSERT INTO seeders (name, url, admin_user, admin_pass) VALUES (?, ?, ?, ?)')
      .run(
        input.name,
        assertSeederUrl(input.url),
        input.adminUser ?? null,
        input.adminPass ?? null,
      );
    return this.get(Number(info.lastInsertRowid))!;
  }

  /**
   * Edits a row in place. Credentials are tri-state: omitted keeps what is
   * stored, `null` clears it, a string replaces it. Without this, a node
   * registered before the credentials feature (or one whose password changed)
   * could only be fixed by deleting it and losing its state.
   */
  update(
    id: number,
    input: {
      name?: string;
      url?: string;
      adminUser?: string | null;
      adminPass?: string | null;
      autoUpdate?: boolean;
    },
  ): Seeder | null {
    if (!this.db.prepare('SELECT id FROM seeders WHERE id = ?').get(id)) return null;
    const sets: string[] = [];
    const values: unknown[] = [];
    if (input.name !== undefined) {
      sets.push('name = ?');
      values.push(input.name);
    }
    if (input.url !== undefined) {
      sets.push('url = ?');
      values.push(assertSeederUrl(input.url));
    }
    if (input.adminUser !== undefined) {
      sets.push('admin_user = ?');
      values.push(emptyToNull(input.adminUser));
    }
    if (input.adminPass !== undefined) {
      sets.push('admin_pass = ?');
      values.push(emptyToNull(input.adminPass));
    }
    if (input.autoUpdate !== undefined) {
      sets.push('auto_update = ?');
      values.push(input.autoUpdate ? 1 : 0);
    }
    if (sets.length > 0) {
      this.db.prepare(`UPDATE seeders SET ${sets.join(', ')} WHERE id = ?`).run(...values, id);
    }
    return this.get(id);
  }

  /**
   * Removes the console row and everything that hangs off it. The node itself is
   * untouched: it keeps running, keeps its files and keeps seeding. This is the
   * one node action that works while the node is unreachable, which is often why
   * it is being removed.
   */
  remove(id: number, actorId: number | null): void {
    // `immediate` takes the write lock before the read. Two API processes share
    // this database, so a deferred transaction could let both see the row and
    // both report success; with the lock, the second one finds nothing and 404s.
    const apply = this.db.transaction(() => {
      const row = this.db.prepare('SELECT name, url FROM seeders WHERE id = ?').get(id) as
        | { name: string; url: string }
        | undefined;
      if (!row) throw new NotFoundException('seeder not found');

      this.db.prepare('DELETE FROM placements WHERE seeder_id = ?').run(id);
      this.db.prepare('DELETE FROM node_torrents WHERE seeder_id = ?').run(id);
      this.db.prepare('DELETE FROM seeders WHERE id = ?').run(id);
      // An open alert for this node can never resolve through the scheduler:
      // it only evaluates nodes that are still in the fleet. Close it here,
      // silently — the node is gone, not recovered.
      this.db
        .prepare(
          `UPDATE alerts SET state = 'resolved', resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
            WHERE state = 'open' AND subject = ?`,
        )
        .run(`seeder:${id}`);
      return row;
    });

    const row = apply.immediate();

    this.audit.record({
      actorId,
      // The subject is a node, not an account: `user_id` is a foreign key to users.
      userId: null,
      action: 'seeder:remove',
      target: String(id),
      status: 'ok',
      before: { name: row.name, url: row.url },
    });
  }

  /** Health check (public endpoint on the seeder; used for the status chip). */
  async poll(id: number): Promise<Seeder | null> {
    const seeder = this.get(id);
    if (!seeder) return null;

    let data: {
      version?: string;
      sha?: string;
      disk?: { free?: number; total?: number };
      quotaBytes?: number;
      usedBytes?: number;
      headroomBytes?: number;
      torrents?: number;
      peers?: number;
      uploadSpeed?: number;
      downloadSpeed?: number;
      /** True when the node accepts POST /api/update from the console. */
      selfUpdate?: boolean;
      stats?: {
        totalTorrents?: number;
        totalPeers?: number;
        uploadSpeed?: number;
        downloadSpeed?: number;
      };
    };
    try {
      const res = await fetch(`${seeder.url}/health`, {
        signal: AbortSignal.timeout(SEEDER_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`health answered ${res.status}`);
      data = (await res.json()) as typeof data;
    } catch (err) {
      // Only the reachability half decides the status. A failure in the write
      // below is our bug and must surface, not paint a healthy node offline —
      // that masking is what made a missing column look like a dead seeder.
      this.logger.debug(`seeder ${id} offline: ${(err as Error).message}`);
      this.db
        .prepare("UPDATE seeders SET status = 'offline', last_seen = datetime('now') WHERE id = ?")
        .run(id);
      return this.get(id);
    }

    this.db
      .prepare(
        `UPDATE seeders SET status = 'online', last_seen = datetime('now'),
           torrent_count = ?, peer_count = ?, upload_speed = ?, download_speed = ?,
           version = ?, sha = ?, free_bytes = ?, total_bytes = ?,
           quota_bytes = ?, used_bytes = ?, headroom_bytes = ?, self_update = ? WHERE id = ?`,
      )
      .run(
        data.torrents ?? data.stats?.totalTorrents ?? 0,
        data.peers ?? data.stats?.totalPeers ?? 0,
        data.uploadSpeed ?? data.stats?.uploadSpeed ?? 0,
        data.downloadSpeed ?? data.stats?.downloadSpeed ?? 0,
        data.version ?? null,
        data.sha ?? null,
        data.disk?.free ?? null,
        data.disk?.total ?? null,
        data.quotaBytes ?? null,
        data.usedBytes ?? null,
        data.headroomBytes ?? null,
        data.selfUpdate ? 1 : 0,
        id,
      );

    // A healthy node is also the only moment we can learn what it holds. A
    // failure here is ours, not the node's, so it must not mark it offline.
    await this.reconcileInventory(id).catch((error) =>
      this.logger.warn(`reconcile of node ${id} failed: ${(error as Error).message}`),
    );
    return this.get(id);
  }

  async pollAll(): Promise<Seeder[]> {
    await Promise.all(this.list().map((s) => this.poll(s.id)));
    return this.list();
  }

  /**
   * The unattended half of the update flow.
   *
   * Runs after the fleet poll: a node whose operator turned auto-update on, that
   * accepts updates and is behind the fleet's target, is asked to update itself —
   * the same call the button makes, with no actor. `updateSoftware` only starts
   * the job, so this returns quickly and the jobs report themselves through their
   * rows; one node failing must not stop the rest of the fleet from being
   * considered.
   */
  async autoUpdateFleet(now = Date.now()): Promise<number> {
    let started = 0;
    for (const seeder of this.list()) {
      if (
        !shouldAutoUpdate({
          autoUpdate: seeder.autoUpdate,
          capable: seeder.pinned || seeder.selfUpdate,
          status: seeder.status,
          version: seeder.version,
          desiredVersion: seeder.desiredVersion,
          updating: seeder.updating,
          lastAttemptAt: seeder.lastUpdateAt,
          now,
        })
      ) {
        continue;
      }
      try {
        await this.updateSoftware(seeder.id, undefined, 'auto');
        started += 1;
        this.logger.log(
          `auto-update started on node ${seeder.id}: ${seeder.version ?? '?'} → ${seeder.desiredVersion ?? '?'}`,
        );
      } catch (error) {
        this.logger.warn(
          `auto-update of node ${seeder.id} not started: ${(error as Error).message}`,
        );
      }
    }
    return started;
  }

  /**
   * Fold one node's inventory into `node_torrents` and settle its placements.
   *
   * This is what turns "which node holds this reciter" from a fan-out into a
   * join, and what makes a placement observable: a request stays pending until
   * the node's own report confirms it. A node that cannot be read keeps its last
   * known answer — silence is not evidence of an empty node.
   */
  private async reconcileInventory(id: number): Promise<void> {
    const row = this.db
      .prepare('SELECT admin_user, admin_pass FROM seeders WHERE id = ?')
      .get(id) as { admin_user?: string | null; admin_pass?: string | null } | undefined;
    if (!row?.admin_user || !row?.admin_pass) return;

    let torrents: SeederTorrent[];
    try {
      torrents = (await this.inventory(id)).torrents;
    } catch (error) {
      this.logger.debug(`node ${id} inventory unavailable: ${(error as Error).message}`);
      return;
    }

    // The upload counters arrived with the same response, so the volume sample is
    // free. A failure here is telemetry's problem, never the node's: placement
    // reconciliation must not stop because a byte count could not be written.
    try {
      const bytes = this.telemetry.recordUploads(id, torrents);
      if (bytes > 0)
        this.logger.debug(`node ${id} uploaded ${bytes} byte(s) since the last sample`);
    } catch (error) {
      this.logger.warn(`upload sample of node ${id} failed: ${(error as Error).message}`);
    }

    const now = new Date().toISOString();
    const upsert = this.db.prepare(
      `INSERT INTO node_torrents (seeder_id, infohash, name, size, done, first_seen, last_seen)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(seeder_id, infohash) DO UPDATE SET
         name = excluded.name, size = excluded.size, done = excluded.done,
         last_seen = excluded.last_seen`,
    );
    const remove = this.db.prepare(
      'DELETE FROM node_torrents WHERE seeder_id = ? AND infohash = ?',
    );
    const markPlaced = this.db.prepare(
      `UPDATE placements SET state = 'placed', verified_at = ?, error = NULL
       WHERE seeder_id = ? AND reciter_id = ?`,
    );
    const markFailed = this.db.prepare(
      `UPDATE placements SET state = 'failed', error = ? WHERE seeder_id = ? AND reciter_id = ?`,
    );

    this.db.transaction(() => {
      const seen = new Set<string>();
      // Only a finished torrent is "placed": a download in progress is present
      // in the inventory but cannot be played yet.
      const complete = new Set<string>();
      for (const torrent of torrents) {
        const hash = torrent.infoHash.toLowerCase();
        seen.add(hash);
        if (torrent.done) complete.add(hash);
        upsert.run(id, hash, torrent.name, torrent.size, torrent.done ? 1 : 0, now, now);
      }

      const known = this.db
        .prepare('SELECT infohash FROM node_torrents WHERE seeder_id = ?')
        .all(id) as { infohash: string }[];
      for (const { infohash } of known) {
        if (!seen.has(infohash)) remove.run(id, infohash);
      }

      const placements = this.db
        .prepare(
          `SELECT p.reciter_id, p.state, p.requested_at, lower(r.infohash) AS hash
           FROM placements p JOIN reciters r ON r.id = p.reciter_id
           WHERE p.seeder_id = ?`,
        )
        .all(id) as { reciter_id: number; state: string; requested_at: string; hash: string }[];

      for (const placement of placements) {
        const next = nextPlacementState({
          current: placement.state as 'pending' | 'placed' | 'failed',
          observed: complete.has(placement.hash),
          expired: isExpired(placement.requested_at),
        });
        if (next.state === 'placed' && placement.state !== 'placed') {
          markPlaced.run(now, id, placement.reciter_id);
        } else if (next.state === 'failed' && placement.state !== 'failed') {
          markFailed.run(next.error, id, placement.reciter_id);
        }
      }
    })();
  }

  /**
   * Fail placements that have waited longer than the TTL. Runs on its own beat,
   * because a node that never answers must not leave a request pending forever:
   * "we asked and nothing happened" is a failure the operator has to see.
   */
  expirePlacements(): number {
    const rows = this.db
      .prepare("SELECT reciter_id, seeder_id, requested_at FROM placements WHERE state = 'pending'")
      .all() as { reciter_id: number; seeder_id: number; requested_at: string }[];
    const fail = this.db.prepare(
      "UPDATE placements SET state = 'failed', error = 'not confirmed within 3 hours' WHERE reciter_id = ? AND seeder_id = ?",
    );
    let expired = 0;
    this.db.transaction(() => {
      for (const row of rows) {
        if (!isExpired(row.requested_at)) continue;
        fail.run(row.reciter_id, row.seeder_id);
        expired += 1;
      }
    })();
    return expired;
  }

  /**
   * Updates the seeder service on this host through Docker.
   *
   * Deliberately narrow: one service, one compose file, no user input. It is off
   * unless `SEEDER_UPDATE=1` is set, because it needs the daemon socket and that
   * is a decision the deployment makes, not a default.
   *
   * Only the node this console runs may be updated here. The command drives the
   * host's Docker socket, so running it for a remote row would rebuild the local
   * seeder and then report a version that never changed.
   *
   * It returns as soon as the job starts. A build takes minutes and the console
   * answers through a proxy that gives up long before that, so progress is the
   * row's `updating` flag and the outcome is the audit entry.
   */
  async updateSoftware(
    id: number,
    actorId?: number,
    trigger: 'manual' | 'auto' = 'manual',
  ): Promise<{ started: true; mode: 'build' | 'pull' }> {
    const seeder = this.get(id);
    if (!seeder) throw new NotFoundException('seeder not found');
    // Two ways to update a node, and the node decides which one applies:
    // pinned is this host (the console drives its own daemon), selfUpdate is a
    // remote node that accepted the job (it drives its own).
    if (!seeder.pinned && !seeder.selfUpdate) {
      throw new BadRequestException(
        'this node does not update itself — enable self-update on it, or update it on its host',
      );
    }
    if (seeder.pinned && this.config.get<string>('SEEDER_UPDATE') !== '1') {
      throw new ServiceUnavailableException(
        'node updates are not enabled on this deployment (set SEEDER_UPDATE=1 and mount the Docker socket)',
      );
    }
    if (this.updates.get(id)?.running) {
      throw new ConflictException('an update is already running on this node');
    }
    const mode = this.config.get<string>('SEEDER_UPDATE_MODE') === 'build' ? 'build' : 'pull';
    this.updates.set(id, { running: true, error: null });
    this.writeUpdateState(id, true, null);
    void this.runUpdate(id, mode, actorId, !seeder.pinned, trigger);
    return { started: true, mode };
  }

  /**
   * Restart a node without touching its image.
   *
   * The action an operator wants when the version is already right: a stuck
   * swarm, a config change on the host, a node that stopped answering peers.
   * Pinned nodes run it through this host's daemon; remote nodes run it
   * themselves, through the same permission their update button uses.
   */
  async restart(id: number, actorId?: number): Promise<{ restarted: true }> {
    const seeder = this.get(id);
    if (!seeder) throw new NotFoundException('seeder not found');
    if (!seeder.pinned && !seeder.selfUpdate) {
      throw new BadRequestException(
        'this node does not accept commands from the console — enable self-update on it first',
      );
    }
    if (seeder.pinned && this.config.get<string>('SEEDER_UPDATE') !== '1') {
      throw new ServiceUnavailableException(
        'node commands are not enabled on this deployment (set SEEDER_UPDATE=1 and mount the Docker socket)',
      );
    }

    let error: string | null = null;
    try {
      if (seeder.pinned) {
        await restartSeederService({
          composeFile: this.config.get<string>('SEEDER_COMPOSE_FILE') ?? '/host/docker-compose.yml',
          project: this.config.get<string>('SEEDER_COMPOSE_PROJECT') ?? 'open-tilawa',
          service: this.config.get<string>('SEEDER_SERVICE') ?? 'seeder',
          timeoutMs: Number(this.config.get<string>('SEEDER_UPDATE_TIMEOUT_MS') ?? 120_000),
        });
      } else {
        const node = await this.requireSeeder(id);
        const res = await this.call(node, '/api/restart', { method: 'POST' });
        if (res.status === 404) {
          throw new Error(
            "this node's seeder is too old to restart itself — update it on its host once",
          );
        }
        await this.waitOnline(id);
      }
      await this.poll(id);
    } catch (err) {
      error = (err as Error).message;
      this.logger.warn(`restart of node ${id} failed: ${error}`);
    }

    this.audit.record({
      actorId: actorId ?? null,
      userId: null,
      action: 'seeder:restart',
      target: String(id),
      status: error ? 'error' : 'ok',
      after: { error, version: this.get(id)?.version ?? null },
    });
    if (error) throw new ServiceUnavailableException(error);
    return { restarted: true };
  }

  /** Wait for a node that was just restarted to answer again. */
  private async waitOnline(id: number, attempts = 20): Promise<void> {
    let row = await this.poll(id);
    for (let attempt = 0; attempt < attempts && row?.status !== 'online'; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      row = await this.poll(id);
    }
    if (row?.status !== 'online') throw new Error('the node did not come back after the restart');
  }

  /** The durable half of the update state, written beside the in-memory copy. */
  private writeUpdateState(id: number, running: boolean, error: string | null): void {
    this.db
      .prepare(
        'UPDATE seeders SET last_update_running = ?, last_update_error = ?, last_update_at = ? WHERE id = ?',
      )
      .run(running ? 1 : 0, error, new Date().toISOString(), id);
  }

  /** Never rejects: the job reports itself through the row and the audit trail. */
  private async runUpdate(
    id: number,
    mode: 'build' | 'pull',
    actorId?: number,
    remote = false,
    trigger: 'manual' | 'auto' = 'manual',
  ): Promise<void> {
    let error: string | null = null;
    try {
      if (remote) {
        await this.startRemoteUpdate(id);
      } else {
        await updateSeederService({
          composeFile: this.config.get<string>('SEEDER_COMPOSE_FILE') ?? '/host/docker-compose.yml',
          project: this.config.get<string>('SEEDER_COMPOSE_PROJECT') ?? 'open-tilawa',
          service: this.config.get<string>('SEEDER_SERVICE') ?? 'seeder',
          mode,
          timeoutMs: Number(this.config.get<string>('SEEDER_UPDATE_TIMEOUT_MS') ?? 600_000),
        });
      }
      // The node comes back on a new image; re-read /health so the row shows the
      // version it is actually running rather than the one it had before. The
      // container is only "started" when compose returns, so give the process a
      // few seconds to bind its port before calling the absence of an answer a
      // failed update.
      let updated = await this.poll(id);
      for (let attempt = 0; attempt < 12 && updated?.status !== 'online'; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        updated = await this.poll(id);
      }
      this.logger.log(`seeder ${id} updated (${mode}) → ${updated?.version ?? 'unknown'}`);
    } catch (err) {
      error = (err as Error).message;
      this.logger.warn(`seeder ${id} update failed: ${error}`);
    } finally {
      this.updates.set(id, { running: false, error });
      this.writeUpdateState(id, false, error);
    }
    this.audit.record({
      actorId: actorId ?? null,
      // The subject is a node, not an account: `user_id` is a foreign key to
      // users, and passing the seeder id here made the audit name whichever user
      // happened to share that number.
      userId: null,
      action: 'seeder:update',
      target: String(id),
      status: error ? 'error' : 'ok',
      after: { mode, remote, trigger, error, version: this.get(id)?.version ?? null },
    });
  }

  /**
   * Ask a remote node to update itself, then wait for the proof.
   *
   * The POST answers 202 before the node does anything, so the request's own
   * success says nothing. What settles it is the sequence every update produces:
   * `running` while it pulls, then silence while it is recreated, then a node
   * answering /health again. A failed pull keeps the node up and reports why, so
   * both outcomes end this loop rather than a timeout.
   */
  private async startRemoteUpdate(id: number): Promise<void> {
    const node = await this.requireSeeder(id);
    const res = await this.call(node, '/api/update', { method: 'POST' });
    if (res.status === 404) {
      throw new Error(
        "this node's seeder is too old to update itself — update it on its host once, then it can",
      );
    }

    const deadline = Date.now() + REMOTE_UPDATE_WAIT_MS;
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      // A node being recreated is offline for a few seconds. That is the normal
      // middle of an update, not a failure, so the read is allowed to throw.
      const state = await this.call(node, '/api/update', { method: 'GET' })
        .then((answer) => this.json<{ running: boolean; error: string | null }>(answer))
        .catch(() => null);
      if (state?.error) throw new Error(state.error);
      const polled = await this.poll(id);
      // A fresh process answers with `running: false`, so any answer at all after
      // the silence means the recreate finished.
      if (state && state.running === false && polled?.status === 'online') return;
      if (Date.now() > deadline) {
        throw new Error('the node did not come back within 5 minutes');
      }
    }
  }

  // ---------- proxy: the seeder's own admin API, on the console's behalf ----------

  async inventory(id: number): Promise<SeederInventory> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(seeder, '/api/torrents', { method: 'GET' });
    const body = await this.json<SeederInventory>(res);
    // A wrong URL that happens to answer 200 (any web UI) must not reach the
    // console as a half-shaped object: the screen dereferences stats.torrents.
    if (!Array.isArray(body.torrents) || typeof body.stats !== 'object' || body.stats === null) {
      throw new BadGatewayException('the seeder answered, but not with a torrent inventory');
    }
    return body;
  }

  /**
   * Who is connected, read live from the node.
   *
   * Deliberately not folded into `poll()`: the fleet row keeps a peer *count* as
   * the last known answer, while this is a snapshot that is wrong thirty seconds
   * later. It is asked for when someone opens the node's screen, and answered
   * from memory on the node — never cached, never stored here.
   */
  async peers(id: number): Promise<SeederPeers> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(seeder, '/api/peers', { method: 'GET' });
    // A node running a seeder from before this endpoint answers 404, which `call`
    // lets through so DELETE can map its own. Here it means one thing: the node
    // is too old to report peers, and saying that beats "non-JSON body".
    if (res.status === 404) {
      throw new BadGatewayException(
        `this node's seeder does not report connected peers${
          seeder.version ? ` (v${seeder.version})` : ''
        } — update it to the current release`,
      );
    }
    const body = await this.json<SeederPeers>(res);
    if (!Array.isArray(body.torrents) || typeof body.total !== 'number') {
      throw new BadGatewayException('the seeder answered, but not with a peer report');
    }
    return body;
  }

  /** Resolve a magnet's metadata through a node (no data kept on the node). */
  async metadata(
    id: number,
    magnet: string,
  ): Promise<{
    name: string;
    infoHash: string;
    size: number;
    files: number;
    magnet: string;
  }> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(
      seeder,
      '/api/metadata',
      {
        method: 'POST',
        body: JSON.stringify({ magnet }),
        headers: { 'Content-Type': 'application/json' },
      },
      30_000,
    );
    return this.json(res);
  }

  /** Ask a node to download and seed a provider release. */
  async importRelease(
    id: number,
    payload: {
      folderName: string;
      name: string;
      tracks: { surah: number; url: string; sizeBytes: number | null }[];
    },
  ): Promise<{ jobId: string }> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(
      seeder,
      '/api/import',
      {
        method: 'POST',
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
      },
      30_000,
    );
    if (res.status === 404) {
      throw new BadGatewayException('this seeder does not support imports — update the node first');
    }
    return this.json<{ jobId: string }>(res);
  }

  async importStatus(
    id: number,
    jobId: string,
  ): Promise<{
    state: 'downloading' | 'seeding' | 'done' | 'failed';
    done: number;
    total: number;
    bytes: number;
    error: string | null;
    result: {
      infohash: string;
      magnet: string;
      sizeBytes: number;
      fileCount: number;
    } | null;
  }> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(
      seeder,
      `/api/import/${encodeURIComponent(jobId)}`,
      { method: 'GET' },
      15_000,
    );
    if (res.status === 404) throw new NotFoundException('the seeder lost the import job');
    return this.json(res);
  }

  async cancelImport(id: number, jobId: string): Promise<void> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(
      seeder,
      `/api/import/${encodeURIComponent(jobId)}`,
      { method: 'DELETE' },
      15_000,
    );
    if (res.status === 404) return;
  }

  async files(id: number): Promise<string[]> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(seeder, '/api/files', { method: 'GET' });
    const body = await this.json<{ files?: unknown }>(res);
    return Array.isArray(body.files) ? (body.files as string[]) : [];
  }

  async addTorrent(
    id: number,
    input: { magnet?: string; torrentPath?: string },
  ): Promise<{ ok: boolean; name?: string; infoHash?: string }> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(seeder, '/api/torrents', {
      method: 'POST',
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json' },
    });
    return this.json<{ ok: boolean; name?: string; infoHash?: string }>(res);
  }

  async verifyTorrentFiles(
    id: number,
    infoHash: string,
    expected: { surah: number; sha256: string | null; bytes: number | null }[] = [],
  ): Promise<{
    ok: boolean;
    infoHash: string;
    checked: number;
    matched: number;
    mismatched: { surah: number; expected: unknown; actual: unknown }[];
    missing: number[];
  }> {
    const seeder = await this.requireSeeder(id);
    const res = await this.call(
      seeder,
      `/api/torrents/${encodeURIComponent(infoHash)}/verify-files`,
      {
        method: 'POST',
        body: JSON.stringify({ expected }),
        headers: { 'Content-Type': 'application/json' },
      },
      120_000,
    );
    if (res.status === 404) {
      throw new NotFoundException('the seeder does not hold that torrent');
    }
    return this.json(res);
  }

  async removeTorrent(id: number, infoHash: string, keepData = false): Promise<void> {
    const seeder = await this.requireSeeder(id);
    const suffix = keepData ? '?keepData=1' : '';
    const res = await this.call(seeder, `/api/torrents/${encodeURIComponent(infoHash)}${suffix}`, {
      method: 'DELETE',
    });
    if (res.status === 404) throw new NotFoundException('the seeder does not hold that torrent');
  }

  /** One body read that explains itself when the peer is not answering JSON. */
  private async json<T>(res: Response): Promise<T> {
    try {
      return (await res.json()) as T;
    } catch {
      throw new BadGatewayException('the seeder answered with a non-JSON body');
    }
  }

  private async requireSeeder(
    id: number,
  ): Promise<BaseSeeder & { adminUser: string | null; adminPass: string | null }> {
    const row = this.db.prepare('SELECT * FROM seeders WHERE id = ?').get(id) as
      Record<string, unknown> | undefined;
    if (!row) throw new NotFoundException('seeder not found');
    return {
      ...mapSeeder(row),
      adminUser: (row.admin_user as string | null) ?? null,
      adminPass: (row.admin_pass as string | null) ?? null,
    };
  }

  /**
   * One HTTP call to the seeder, authenticated with the row's stored Basic
   * credentials. Failures are translated at the boundary so the console can
   * tell "the node is unreachable" from "the node refused the credentials".
   */
  private async call(
    seeder: BaseSeeder & { adminUser: string | null; adminPass: string | null },
    pathname: string,
    init: RequestInit,
    timeoutMs = SEEDER_TIMEOUT_MS,
  ): Promise<Response> {
    const headers = new Headers(init.headers);
    if (!seeder.adminUser || !seeder.adminPass) {
      throw new BadGatewayException(
        'no credentials stored for this seeder — edit the row and add the admin user and password',
      );
    }
    if (seeder.adminUser && seeder.adminPass) {
      headers.set(
        'Authorization',
        `Basic ${Buffer.from(`${seeder.adminUser}:${seeder.adminPass}`).toString('base64')}`,
      );
    }
    let res: Response;
    try {
      res = await fetch(`${seeder.url}${pathname}`, {
        ...init,
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const error = err as Error;
      const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
      throw new BadGatewayException(
        timedOut
          ? `seeder timed out after ${SEEDER_TIMEOUT_MS}ms`
          : `seeder unreachable: ${error.message}`,
      );
    }
    if (res.status === 401) {
      throw new BadGatewayException('the seeder refused the stored credentials');
    }
    if (!res.ok && res.status !== 404) {
      const detail = await res.text().catch(() => '');
      throw new BadGatewayException(
        `seeder answered ${res.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`,
      );
    }
    return res;
  }
}

function emptyToNull(value: string | null): string | null {
  if (value === null) return null;
  return value.trim() === '' ? null : value;
}

/** `http://seeder:8085` is the node this console manages, in its own project. */
function isServiceHost(url: string, service: string): boolean {
  try {
    return new URL(url).hostname.toLowerCase() === service.toLowerCase();
  } catch {
    return false;
  }
}

/** The version in the checkout the host builds from. */
function treeVersion(): string | null {
  try {
    const pkg = JSON.parse(readFileSync('/host/apps/seeder/package.json', 'utf8')) as {
      version?: string;
    };
    return pkg.version ?? null;
  } catch {
    return null;
  }
}

/** The image tag this host deploys, when it pulls rather than builds. */
function imageTag(): string | null {
  try {
    const env = readFileSync('/host/.env', 'utf8');
    const match = env.match(/^SEEDER_IMAGE=(.*)$/m);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

/**
 * A registry tag is only a version when it carries one. `:latest` and `:local`
 * say nothing, and pretending they do would make every node look up to date.
 */
function tagVersion(tag: string | null): string | null {
  if (!tag) return null;
  const match = tag.match(/(\d+\.\d+\.\d+)/);
  return match ? match[1] : null;
}

function mapSeeder(r: Record<string, unknown>): BaseSeeder {
  return {
    id: r.id as number,
    name: r.name as string,
    url: r.url as string,
    status: r.status as Seeder['status'],
    lastSeen: (r.last_seen as string | null) ?? null,
    torrentCount: r.torrent_count as number,
    peerCount: r.peer_count as number,
    uploadSpeed: r.upload_speed as number,
    downloadSpeed: r.download_speed as number,
    hasCredentials: Boolean(r.admin_user && r.admin_pass),
    version: (r.version as string | null) ?? null,
    sha: (r.sha as string | null) ?? null,
    selfUpdate: Boolean(r.self_update),
    autoUpdate: Boolean(r.auto_update),
    freeBytes: (r.free_bytes as number | null) ?? null,
    totalBytes: (r.total_bytes as number | null) ?? null,
    quotaBytes: (r.quota_bytes as number | null) ?? null,
    usedBytes: (r.used_bytes as number | null) ?? null,
    headroomBytes: (r.headroom_bytes as number | null) ?? null,
    updateRunning: Boolean(r.last_update_running),
    updateError: (r.last_update_error as string | null) ?? null,
    lastUpdateAt: (r.last_update_at as string | null) ?? null,
  } as BaseSeeder & { updateRunning: boolean; updateError: string | null };
}
