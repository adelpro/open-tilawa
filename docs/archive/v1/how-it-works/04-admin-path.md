> **Archived v1 doc.** This describes the retired Tilawah v1 stack; its commands, ports and hostnames are historic.
> Current documentation starts at [docs/README.md](../../../README.md).

# What the console can touch

![What the console can touch](04-admin-path.png)

One page, one API, two things behind it.

- **the nodes** — the API talks to each seeder's admin port with stored
  credentials: add a torrent, drop a torrent, read health, disk and quota.
- **the local docker daemon** — mounted as a socket, used for one thing only:
  updating the node that runs on this host. It is admin-only, CSRF-guarded and
  audited.

The console is not a remote shell. Everything it does goes through the node's own
API, which stays the authority — the console reads live inventory and caches it
for its own screens, but the node stays the truth.

**Remove node** on the Seeders screen is row-only: the console row and the
placement and inventory data cached for it disappear, and the node keeps its
files and keeps seeding. Removing data is a separate, per-torrent action on the
node.

Details: [INFRASTRUCTURE.md](../../../operations/infrastructure.md) §5.
