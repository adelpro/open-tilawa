> **Archived v1 doc.** This describes the retired Tilawah v1 stack; its commands, ports and hostnames are historic.
> Current documentation starts at [docs/README.md](../../README.md).

# Releasing

## Repo version

The root `package.json` carries the release coordinate for the repository as a
whole (`open-tilawa`, private). It is deliberately **not** a workspace root: no
app reads it, and each app keeps its own version and its own build. Its job is to
answer "what was in that repo release?" without diffing branches.

| Repo | web | admin | seeder |
|---|---|---|---|
| 1.6.8 | 1.8.3 | 1.26.5 | 1.4.3 |

Bump the root version when you tag a repo release, and name the three app
versions in the tag notes.

## App versions

Three apps ship independently and carry their own version:

| App | Package | Version also in |
|---|---|---|
| `apps/web` | `apps/web/package.json` | nothing else: `APP_VERSION` is imported from it at build, and the header and about page read that |
| `apps/admin` | four package files: `apps/admin/package.json`, `apps/api`, `apps/web`, `libs/core` | `apps/web` injects it at build (`__APP_VERSION__`); `apps/api` reports its own at `/health` |
| `apps/seeder` | `apps/seeder/package.json` | `/health` reports it as `version`; the Dockerfile carries a `LABEL version` |

## Lock the version

A version is two fields that must agree, or the release lies about itself:

1. `package.json` → `version`
2. the lockfile root → `version` and `packages[""].version` (web and seeder use
   npm lockfiles; admin uses yarn 4, which does not record it)

There is no third copy. `apps/web/src/constants/version.ts` imports the version
from `package.json`, so the number in the header, the about page and the build is
the same number — bumping the package is the whole job.

**Admin is the exception, and it bites.** The console is four workspaces and all
four `package.json` files carry the version: `apps/admin/package.json`,
`apps/api`, `apps/web`, `libs/core`. Two of them are observable, and each one
lies about a different surface — `apps/web` feeds `__APP_VERSION__` (the console
footer), `apps/api` answers `/health`. `npm version` only knows web and seeder,
so admin is four edits and a rebuild of both images. Release 1.8.0 shipped with
one of the four bumped; `/health` answered the old number while everything else
looked green.

## Tag

Tags are prefixed by app from 1.3.2 onwards:

```bash
git tag -a web-v1.3.2   -m "web 1.3.2 — …"
git tag -a admin-v1.23.1 -m "Tilawa Admin 1.23.1 — …"
git tag -a seeder-v1.3.2 -m "seeder 1.3.2 — …"
```

A repo release is tagged with the root version and no prefix: `v1.4.0`. It marks
the commit that carries all three app versions listed above; the per-app tags
still point at the commits that actually changed each app.

Earlier tags are plain `v1.x` and are therefore ambiguous when two apps share a
number — `v1.3.2` is the seeder release, `v1.3.0` the web one. Do not reuse an
existing tag; add the prefix instead.

A `v*` tag publishes the multi-arch seeder image through
`.github/workflows/publish-seeder.yml` — **the tag alone is the trigger**,
whether or not the seeder changed. A push to `main` that touches
`apps/seeder/**`, `deploy-node.sh` or that workflow publishes too. Both emit
`:latest`, `:sha` and the tag name, built for amd64 and arm64 because seeders are
often single-board computers.

## Order

```bash
# 1. version + lockfile agree, code committed
# 2. build it, or the tag points at something that never compiled
yarn workspace @tilawa-admin/web build
( cd apps/web && npm run build )

# 3. commit, tag, push
git commit -am "chore(release): <app> <version>"
git tag -a <app>-v<version> -m "<app> <version> — <one line>"
git push origin develop
git checkout main && git merge --ff-only develop && git push origin main
git checkout develop
git push origin <app>-v<version>

# 4. deploy every service whose code changed
docker compose up -d --build web          # or admin-web, admin-api, seeder

# 5. evict what the deploy replaced (see "Purge the edge")
( cd apps/web && CF_API_TOKEN=... CF_ZONE_ID=... node scripts/purge-cache.mjs )
( cd apps/admin/apps/web && CF_API_TOKEN=... CF_ZONE_ID=... node scripts/purge-console.mjs )
```

### Purge the edge

Two hosts cache HTML at Cloudflare, and each has its own list because they are built
differently:

- **`tilawah.cc`** — the prerendered pages, cached for an hour by design
  (`s-maxage=3600`). `apps/web/scripts/purge-cache.mjs` reads `dist/purge-urls.txt`,
  the list the build itself wrote, so the English twins are evicted too.
- **`console.tilawah.cc`** — one SPA shell served for every screen. A Cache Rule on
  that host ignores the origin's `no-cache`, and the shell names a hashed bundle:
  once a new build replaces it, a cached shell points at a script that answers 404
  and the console is blank until the TTL runs out. `apps/admin/apps/web/scripts/
  purge-console.mjs` evicts the shell, the prerendered pages and every
  `/console/...` route; a test fails when the router gains a screen that list does
  not name.

Both scripts print what they would evict and exit 0 without `CF_API_TOKEN` /
`CF_ZONE_ID`: a missing purge is a stale hour, not a failed deploy.

`develop` and `main` are kept identical: `main` is fast-forwarded, never merged
into by hand, so `git rev-list --count main..develop` is 0 between releases.

## Verify the deploy

A container that started is not a release that shipped. Three reads answer it:

```bash
curl -s https://console.tilawah.cc/health        # admin-api version
curl -s https://console.tilawah.cc/api/public/reciters | head -c 200
docker exec open-tilawa-seeder node -e \
  "fetch('http://127.0.0.1:8085/health').then(r => r.json()).then(console.log)"
```

For the web copy, read the bundle the page actually serves rather than the
source — Vite hashes the asset, so a stale `index-*.js` is a deploy that did not
land:

```bash
asset=$(curl -s https://tilawah.cc/ | grep -o 'assets/index-[A-Za-z0-9_-]*\.js' | head -1)
curl -s "https://tilawah.cc/$asset" | grep -c '<a string you changed>'
```

Then run the two checks no file can answer — that a `/listen` link plays the
surah it names, and that the sitemap lists pages that exist:

```bash
cd apps/web && npm run check          # CHECK_URL=https://staging.tilawah.cc to aim elsewhere
```

It opens the deployed site in a real browser (Playwright is not a dependency; see
the note at the top of `scripts/screenshots.mjs`), reads the `<audio>` source
rather than the screen, and exits non-zero on any failure. 1.13.21 was a release
where every surah page opened Al-Fatihah, and nothing in the build or the tests
could see it: the URL was right and the file was wrong.

The sitemap has a second, stricter audit — the failures Search Console reports days
later rather than when you look, such as a listed page that is `noindex`, a canonical
pointing somewhere else, or an `hreflang` group that is not reciprocal:

```bash
cd apps/web && python3 scripts/sitemap-audit.py   # SITEMAP_SITE= to aim elsewhere
```

The version lines are the ones that catch a half-done bump, because each app
surface reads a different file. 1.8.0 shipped with three of admin's four
`package.json` files left on the previous version; every screen looked right
except `/health`.

## The stack

One Compose project. Production is the only environment; the web app also has a
**preview channel** on that same project (see below).

```bash
# ports 8084 (edge), 8083 (tracker), 8085 (seeder), 9400/9410 (admin)
docker compose up -d --build <service>
```

### The preview channel (`staging.tilawah.cc`)

The player is a static bundle, so it is the one thing that can be looked at
before it is promoted without touching a volume. `web-staging` is a service in
*this* project, not a second stack: no volumes of its own, the same two read-only
corpus mounts, the prod catalogue and gun relay, and behind the same `edge` on a
second vhost. It is profile-gated, so a plain `up -d` never starts it.

```bash
# once
git worktree add ../open-tilawa-staging staging

# every preview
git -C ../open-tilawa-staging merge --ff-only develop
docker compose --profile preview up -d --build web-staging
```

DNS is one proxied CNAME to the `tilawah` tunnel (`~/cloudflared-tilawah/dns.sh
apply`), and the tunnel config has a `staging.tilawah.cc` ingress on the same
edge port. Because the origin differs from prod, the admin API's
`ADMIN_CORS_ORIGIN` must list it or the catalogue call fails (an unlisted origin
is refused as a 500, not a blocked read).

It is a UI canary, not a data sandbox: favourites, settings and view counts
written from staging are real. Do not call it staging in a way that implies
isolated data.

TURN is an overlay of the same project, not a stack of its own:

```bash
docker compose -f docker-compose.yml -f docker-compose.turn.yml up -d turn
```

`edge` renders its vhosts with `envsubst` when it starts, so a change to `.env`
needs `docker compose up -d --force-recreate edge`. A restart re-runs the same
rendered config, which is how a new hostname "does nothing".

Rules that survive from the two-stack period, because each one cost production an
outage or a scare:

1. **A Compose file declares its project `name:`.** Without it Compose falls back
   to the directory name. When staging and production both resolved to
   `open-tilawa`, a staging deploy replaced the production `edge`/`web`/`tracker`
   containers and `tilawa.quran.us.kg` answered 502 for as long as it took to
   notice.
2. **Never rename a project casually.** Compose derives volume names from the
   project, so renaming `open-tilawa` creates fresh empty volumes and orphans
   `open-tilawa_seed_downloads` (the corpus) and `open-tilawa_admin_data`.
3. **One environment, one env file.** A full second stack — anything that owns a
   volume — gets its own project *and* its own file, never a `STAGING_*` prefix
   inside `.env`, and a fixture dataset rather than a second copy of the 32 GB
   corpus: content is not environment-specific. The web-only preview is the
   exception that proves the rule: it owns nothing, so it is a service in this
   project. The removed full stack is recoverable from git history
   (`git log --all -- docker-compose.staging.yml`).

## Branches

Three long-lived branches, and nothing else:

| Branch | Holds |
|---|---|
| `develop` | where work lands. Every feature branch merges here and is deleted. |
| `staging` | a promotion of `develop`, for a build to be looked at before it is called a release. Fast-forwarded from `develop`, never committed to. |
| `main` | what shipped. Fast-forwarded from `staging` when a release is tagged. |

Feature branches are short-lived: merge into `develop`, then delete both the local
and the remote branch. A branch that is *not* merged but is worth keeping becomes
an `archive/<name>` tag rather than a branch, so the ref survives without adding
a fourth head. `git branch -a` should only ever list the three above.

## Deploying from a working tree

Every deploy here builds the working tree, not a commit. That makes it easy to
ship something the repository does not have — commit before deploying, and check
`git status` when a running node reports a version you cannot find a tag for.
