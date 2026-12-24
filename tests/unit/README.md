# Unit tests

An index of the Vitest suites with what each one proves. The commands are in [CONTRIBUTING.md](../../CONTRIBUTING.md#run-the-checks).

## Environment

- Node, no browser and no Nuxt runtime (`vitest.config.ts`): the suites cover pure functions and browser services with a standard stand-in (`fake-indexeddb` for the library). What needs a real page is in the [end-to-end suite](../e2e/README.md).
- No network: `fetch` and `$fetch` are stubbed where a client is tested.
- `sourceFixtures.json` holds real answers of MangaUpdates and RanobeDB, shortened. A mapper is tested on a real answer, not on an invented one.
- `pnpm typecheck` also covers this folder (`tests/tsconfig.json`).

## Suites

### Lists

- `tierlistOps.test.ts`: creation, adding (one category per list, no duplicate by id or by title), moves (index, edges, vertical, horizontal), tiers (add, remove, reorder without losing any), displayed title per language.
- `history.test.ts`: states kept for undo and redo: what they bring back, their independence from the list, typing grouped into one step, which works moved between two states, a work taken out of a state.
- `tierlistSchema.test.ts`: validation and repair of a stored or imported list: other versions refused, colours, covers from unknown hosts dropped, unknown, duplicated or missing placements, items of another category.
- `library.test.ts`: create, rename, duplicate, delete, sample and import of a list on an in-memory IndexedDB.
- `backup.test.ts`: backup and restore of every list: nothing duplicated or replaced, unreadable lists named, the message shown.
- `manualWork.test.ts`: works added by hand: cover resizing, title and year, survival of the cover through the schema and the export.

### Finding works

- `merge.test.ts`: `sameWork` (ids first, then titles and years), `mergeResults` (one result per work, loose matches dropped, order), the index used to mark works already in the list, what a list item keeps.
- `sources.test.ts`: MangaUpdates, RanobeDB and AniList mappers on real answers, categories, waiting time after a 429.
- `kitsu.test.ts`: Kitsu categories, ids and mapper; MangaUpdates categories; exact title match used by imports.
- `text.test.ts`: descriptions to plain text, normalized titles, format suffix.

### Import and export

- `import.test.ts`: MyAnimeList files (gzip included), statuses, score bands, the plan (placement, what is set aside), the search of MAL works across AniList, Kitsu and MangaUpdates with waits and failures.
- `exportImage.test.ts`: text wrapping, layout of the picture, credits, PNG or JPEG choice, file names and sizes.
- `exportCsv.test.ts`: escaping, formulas neutralized, order of the rows.

### Server and hosting

- `images.test.ts`: allowed image hosts and addresses, direct or through the proxy, accepted image types, cache keys.
- `serverLimits.test.ts`: one cache entry per cover, cache eviction, per-visitor limits (2,000 covers at once pass), Content-Security-Policy.
- `misc.test.ts`: ids over plain HTTP, tier colours, sources of each category, their names in a sentence, links to their pages.
