---
name: add-source
description: Add a data source of works (a site or API with search, details and covers) to TierMaker, or change how an existing one is queried. Use when the owner asks to search or import from another site ("ajoute la source X", "cherche aussi sur Y").
---

# Add a source

## 1. Check it first

- Measure what it finds that the current sources lack, on real titles that are hard to find today, before writing any code. A source that adds nothing is not added. Read [decision 0005](../../../docs/decisions/0005-free-keyless-data-sources.md) first: it lists the sources already rejected and why.
- Read its terms: automated use allowed, rate limit, credit asked for. The site has no secret: a source that needs a key or an account is a large change to propose to the owner first.
- Check three facts with real requests: does the API send CORS headers (the browser calls it) or not (our server relays it), does the image host send them, which ids of other sources does it give.
- Record the choice in decision 0005, with the measures.

## 2. Declare it

- `shared/types/tierlist.ts`: its id in `ProviderId`. Shared files contain it, so it never changes afterwards.
- `shared/utils/sources.ts`: its entry (name, searched categories, page of a work, cover host, browser origin, credit). The place in the object is its priority. The image hosts, the Content-Security-Policy, the list schema, the links, the exported credits and the About page follow.

The typecheck then names what is still missing.

## 3. Query it

- **It answers the browser**: a client in `app/utils/search/<source>.ts` (`kitsu.ts` is the model), and its line in `CLIENTS` (`app/utils/search/sources.ts`).
- **It does not**: a mapper in `server/utils/<source>.ts`, the routes `server/api/<source>/search.get.ts` and `series/[id].get.ts` (cached, `searchTerm` and `numericId` to validate), its budget in `server/utils/upstream.ts`, then `relayed('<source>')` in `CLIENTS`. Add the path of its routes to `server/middleware/rateLimit.ts`, so that the per-visitor search limit applies to them.
- Descriptions go through `plainText`, titles stay as text. Every id it gives for another source goes in `crossRefs`: this is what avoids duplicates.
- **MyAnimeList imports**, when it knows MAL ids or titles: a lookup in `app/utils/import/sources.ts` and its place in `MAL_SOURCES`.

## 4. Check it

- Unit tests of the mapper on a real answer, shortened, in `tests/unit/sourceFixtures.json`; the expected order in the `sourcesFor` test (`tests/unit/misc.test.ts`).
- `pnpm lint`, `pnpm typecheck`, `pnpm knip`, `pnpm test`, then the end-to-end suite on the production build: only this build sends the Content-Security-Policy.
- A search and an import against the real source, in the browser, on the production build: no blocked request in the console, the covers show, the preview has its summary, the exported image has the covers and the credit.
- When it is queried by an import: an export of 1,000 works, within its rate limit.

## 5. Document it

The sources table of `docs/architecture.md`, the list of sources in `AGENTS.md` (*Trust boundaries*), `docs/releases/unreleased.md`, and the privacy text of the About page when the browser calls it directly. The root README only if the owner asks.
