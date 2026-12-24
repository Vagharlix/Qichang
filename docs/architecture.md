# Architecture

How the site is built, how it is checked and published, and the traps already met. The working rules are in [AGENTS.md](../AGENTS.md), the commands in [CONTRIBUTING.md](../CONTRIBUTING.md), the reasons behind the product in [decisions/](decisions/), running it on a server in [deployment.md](deployment.md).

## Overview

One Nuxt 4 application, one Docker image:

- **In the browser**: everything about lists. They are stored in IndexedDB, edited, imported and exported there. Searches and imports call AniList and Kitsu directly.
- **On the server** (Nitro, `node-server` preset): the pages, a proxy with a disk cache for cover images, and two relays for the sources a browser cannot call (MangaUpdates, RanobeDB). No database, no account, no secret.

`/` and `/about` are prerendered; `/lists` and `/lists/:id` are browser-only (`ssr: false`), since lists only exist there. `/editor` redirects to `/lists`.

## Code map

| Folder | Role |
| --- | --- |
| `app/pages/` | home, about, the library (`lists/index.vue`), the editor (`lists/[id].vue`) |
| `app/components/tier/` | the board: `TierBoard` (cover menu), `TierRow` (label, tier editor), `TierItemCard` (cover, keyboard), `TierReserve` (Unranked), `TierItemPreview` (details of an item or of a search result) |
| `app/components/search/` | `SearchPanel`, `SearchResultCard`, adding by hand |
| `app/components/import/` | `ImportModal`: reads the list and adds the works; `ImportReview`: what was found, what is left out and why, statuses and placement; `ImportWorkLinks`: the works left out, linked to their page |
| `app/components/library/` | library cards, new list window |
| `app/components/CoverImage.vue` | the only `<img>` for covers |
| `app/composables/` | `useLibrary` (live summaries), `useListHistory` (undo and redo), `useWorkSearch` (search as you type), `useMediaDetails` (preview details) |
| `app/stores/tierlist.ts` | the open list: changes, autosave, announcements for screen readers |
| `app/utils/` | pure logic and browser services: list operations, storage, exports |
| `app/utils/search/` | how to query each source (`sources.ts`), AniList and Kitsu clients, request errors, merge without duplicates |
| `app/utils/import/` | MyAnimeList file parser, AniList list and MAL work lookups, import plan |
| `shared/types/`, `shared/schemas/` | `TierList` and its validation |
| `shared/utils/` | the registry of sources (`sources.ts`), image hosts, text cleaning, security headers |
| `server/api/`, `server/utils/` | `/api/img`, `/api/mangaupdates/*`, `/api/ranobedb/*`, per-visitor limits, source budgets, image cache |

## Lists and storage

A `TierList` holds its tiers (ordered item ids), its Unranked ids, and an `items` record: each item keeps a snapshot of its work (`MediaSummary`: titles, cover address, year, ids on every known source), so a list opens without any request.

- **Storage**: Dexie, tables `lists` and `details` (`app/utils/db.ts`). IndexedDB cannot store Vue proxies: `plainList()` before every write.
- **Autosave**: the store writes 400 ms after the last change, and at once when the page is hidden or closed. A closing page drops the writes in progress, so `saveListOnExit` commits its own without waiting for the answer. Opening a list goes through `parseTierList`, which repairs placements, and is not a change: the list keeps its date.
- **Undo and redo**: `useListHistory` keeps the last 100 states of the open list in memory, on VueUse's `useManualRefHistory`; what a state holds and how two states compare is in `app/utils/history.ts`. The store's watcher records one step per action, whatever changed the list, so a new action needs nothing more. Works are shared between the states, not copied. Text typed or a colour adjusted without a 1 s pause is one step. An item removed because its details revealed a duplicate is taken out of every state.
- **Library**: `useLibrary` follows the table (`liveQuery`) and builds summaries.
- **Shared file**: the `.json` export is the list itself. An import always gets a new id, so nothing is overwritten.
- **Backup**: `app/utils/backup.ts` puts every stored list in one file, `{ backupVersion: 1, lists }`, opened like a shared file ([decision 0019](decisions/0019-backup-file.md)). Each list goes through `parseTierList` on its own, so one that cannot be read does not block the others. A list keeps its id and dates; one with the same content as a stored list is left out, one whose id is taken by another version gets a new id. All are written in one transaction.
- **Works added by hand**: provider `custom`, a random id, a cover reduced in the browser and kept in the list as a data URL.

## Finding works

`shared/utils/sources.ts` is the registry of sources: name, searched categories, page of a work, cover host, browser origin and credit. The accepted image hosts, the Content-Security-Policy, the providers a list may hold, the links and the About page derive from it. `app/utils/search/sources.ts` says how to query each one, from the browser or through our server. The `add-source` skill (`.claude/skills/add-source/`) lists the steps to add one.

The registry's order is the priority; the sources of a category, best first:

| Category | Sources |
| --- | --- |
| Anime | AniList, Kitsu |
| Manga, Manhwa / Manhua / Webtoon | AniList, MangaUpdates |
| Light novel / Web novel | AniList, RanobeDB, MangaUpdates |

- They are queried in parallel, 350 ms after the last key. Answers are shown as they arrive and kept in memory.
- `mergeResults` folds the same work into one result: shared ids first, then normalized titles with years at most 3 apart. The best source describes it, the others complete it. Secondary sources search loosely, so their extra results are kept only when they contain every search term.
- **AniList** allows about 30 requests a minute per visitor. Its `Retry-After` is not readable from a script; `X-RateLimit-Reset` is.
- **MangaUpdates and RanobeDB** send no CORS headers, hence our routes. Answers are cached on the server (searches 1 h, work pages 24 h, 20 MB at most) and requests stay under 60 a minute per source.
- **Details** (summary, genres) are fetched for the preview only and cached 7 days in IndexedDB. For a RanobeDB work they bring its AniList and MAL ids after it was added: if they reveal a duplicate, the new item is removed.

## Importing a list

1. **Read**: a public AniList list by user name (`MediaListCollection`, 500 per block), or a MyAnimeList export file (`.xml` or `.xml.gz`, parsed in the browser).
2. **Find** the works of a MAL export: each source of `MAL_SOURCES` looks for what the previous ones lack: AniList by MAL id (50 per request), then Kitsu by MAL id, then, for manga, MangaUpdates by exact title (200 lookups at most). When a source asks to slow down, the import waits and says for how long.
3. **Plan** (`planImport`, pure): works of another category, unchecked statuses (*Planning* by default) and works already in the list are set aside and counted.
4. **Review and add**: everything in Unranked by default, or placed by score: the user's own score range is split between the tiers.

An AniList manga list also holds manhwa and novels, and a MAL export does not say which is which: `categoryOf` sorts them.

## Image export

The picture is drawn on a 2D canvas (`app/utils/exportImage.ts`), 8 covers loading at a time, at twice the screen size but at most 16,000 px a side. *Export image* saves a PNG, or a JPEG when the PNG would weigh over 8 MB ([decision 0014](decisions/0014-lighter-image-for-big-lists.md)). A cover served without CORS headers taints the canvas and makes the export fail, which is why every other cover goes through `/api/img`.

## Server

- **`/api/img`** fetches a cover from a host of the registry (`shared/utils/images.ts`) and keeps it on disk: 30 days, `NUXT_IMAGE_CACHE_MAX_MB` at most, oldest deleted first. The query string is dropped, so a cover has one copy.
- **Limits** ([decision 0013](decisions/0013-caps-and-visitor-limits.md)): per visitor (`RATE_RULES`, token buckets) and per source (`upstream.ts`). Covers already in the cache are not limited. The visitor's address comes from `X-Forwarded-For` only with `NUXT_TRUST_PROXY=true`.
- **Headers**: a Content-Security-Policy and its companions on every response, in production only (Vite loads code in ways the policy would block). HSTS is set by the HTTPS proxy.

## Continuous integration

On every pull request and every push to `dev`, on `ubuntu-24.04`. Node comes from `.node-version`, pnpm from `packageManager`. Every action is pinned to a commit SHA with its version in a comment, checkouts keep no credentials (`persist-credentials: false`), and each workflow reads only (`contents: read`) except the jobs that publish and the one that closes issues.

- **`checks.yml`, job `checks`**: ESLint, typecheck (site, server and tests), knip (unused files, exports and dependencies, `knip.jsonc`), unit tests.
- **`checks.yml`, job `docker`**: builds the amd64 image, hence the production build; publishes nothing.
- **`e2e.yml`**: production build, then the Playwright suite against it. The report and the traces are uploaded on failure.
- **SonarQube Cloud** analyses every pull request automatically (check *SonarCloud Code Analysis*, settings in `.sonarcloud.properties`).
- **`issue-template.yml`** closes a new issue whose template section is missing or empty, except the owner's and collaborators' (`.github/scripts/issue-template.mjs`); on a pull request that touches it, it runs its tests.
- **Dependabot** (`.github/dependabot.yml`): monthly, grouped by ecosystem, into `dev`. Left out: Playwright (pinned to the Chromium of the cloud sessions) and the major versions of TypeScript, VueUse, h3 and the Node types, which follow another package.

## Release pipeline

- **Notes**: `docs/releases/X.Y.Z.md`, one file per published version; `unreleased.md` collects the changes merged since the last one. Sections `### Added`, `### Changed`, `### Fixed`, one line per change from the user's point of view, no title. On GitHub, `.github/release-install.md` (how to run the image) follows them after `---`.
- **Triggers** (`release.yml`): a push to `dev` that adds or changes `docs/releases/X.Y.Z.md` (version = `package.json`; nothing if its tag exists, so bump the version with the notes); a pushed `vX.Y.Z` tag; or Actions → *Run workflow* with a tag (`-beta.N` = pre-release; no tag = build only). A version without its notes file fails before anything is built. A pull request that changes the workflow or the `Dockerfile` builds everything and publishes nothing.
- **Published**: the image `ghcr.io/vagharlix/tiermaker` for amd64 and arm64 (`X.Y.Z`, plus `X.Y` and `latest` except for a pre-release), then the GitHub release `vX.Y.Z`.
- **Branches** ([decision 0017](decisions/0017-main-holds-published-versions.md)): `dev` receives every pull request; `main` always holds the code of the last published version. Once the release is published (not a pre-release), the job *Move main to the released commit* fast-forwards `main` through the API (`force=false`: a diverged `main` makes the job fail instead of being rewritten). A failed build or publication leaves `main` where it was; the job can be run again alone.
- **`main` as GitHub's default branch**: the displayed README, the issue template, the issue bot, `dependabot.yml` and the monthly schedule are read from it, so their changes take effect at the next release. *Run workflow* also proposes it: choose the branch. `Closes #N` in a pull request into `dev` does not close the issue at the merge: close it by hand. Dependabot's version updates target `dev`, but its security updates always target the default branch: redo them on a branch from `dev`.
- **Monthly rebuild**: on the 3rd, the image of the last stable version is rebuilt without cache on an up-to-date Node and Debian, under the same tags, without a new GitHub release.
- **Build**: only the runtime stage runs under arm64 emulation; the Nuxt build is plain JavaScript and is built once. The workflow reads the build cache without writing it: the `docker` job of `checks.yml` writes it on the same commit, and two writers at once make the build fail.

## Cloud sessions

- `.claude/hooks/session-start.sh` installs the dependencies, again only when the lockfile, `package.json` or the script change.
- Everything runs there, end-to-end tests included: Chromium is preinstalled, at the version `@playwright/test` is pinned to. Do not run `playwright install`.
- Node's `fetch` ignores the session's proxy: start the server with `NODE_USE_ENV_PROXY=1` so `/api/img` and the two relays can go out.
- `docker build` behind that proxy: `--network host`, `--build-arg HTTPS_PROXY=$HTTPS_PROXY`, `--secret id=extra_ca,src=/root/.ccr/ca-bundle.crt`.

## Known pitfalls

- **vue-draggable-plus replaces the array** (it emits a copy) instead of mutating it: always a `v-model` on a get/set `computed` that goes through the store (`setContainerItems`), never `:model-value` alone.
- **A component rendered in a SortableJS list has exactly one root element and no HTML comment at the root of its template.** Otherwise Vue makes it a fragment in development and can no longer remove the node SortableJS moved: covers appear twice while the state is right.
- **SortableJS runs with `forceFallback`** (emulated pointer events), the same for every pointer and drivable by Playwright, unlike native drag and drop. It samples the pointer every 50 ms: move the mouse in small steps in a test (`dragWithMouse`).
- **Changing the list while a cover is dragged leaves it on screen twice**: SortableJS still holds the old node. The undo shortcuts do nothing during a drag.
- **A search result dropped into a tier** arrives in the `v-model` under a temporary id (`result:…`), which `setContainerItems` replaces with a real item.
- **Covers are requested in one CORS mode only**, through `<CoverImage>`: see [the lost covers analysis](history/COVER-CORS-CACHE-RCA.md).
- **The Content-Security-Policy exists in production only**: an API or image host missing from the registry of sources works with `pnpm dev` and is blocked once built. Zod runs in `jitless` mode because the policy forbids `new Function`.
- **`crypto.randomUUID` is missing over plain HTTP**: use `newId()`.
- **`NewListModal` is `<LibraryNewListModal>`** in templates: Nuxt adds the folder name.
- **The duplicate check on adding does not use `createWorkIndex`**: `findDuplicateItem` runs once per added work, and building the index each time made adding 1,000 works 7 times slower (0.17 s to 1.3 s). The index is for checking many works against one unchanged list.
- **The image cache path is relative to the working directory** of the server: `/app/.data` in the image, a volume.
- **Nitro's default in-memory cache never forgets**: the `cache` storage is an LRU capped at 20 MB.
- **`@playwright/test` is pinned** (1.63.0) to the Chromium of the cloud sessions. **TypeScript is pinned** to 6.0.3: `vue-tsc` does not support version 7 yet.
