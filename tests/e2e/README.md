# End-to-end tests

The Playwright suite drives the real site in Chromium at desktop size. It keeps only what unit tests cannot see: dragging, the keyboard, IndexedDB across reloads, downloads, the canvas. The commands are in [CONTRIBUTING.md](../../CONTRIBUTING.md#run-the-checks).

## Environment

- CI runs it against the production build (`E2E_PREVIEW=1`), the only one that sends the Content-Security-Policy.
- **No network**: `helpers.ts` serves generated covers and each file answers AniList, Kitsu, MangaUpdates and RanobeDB itself. Only the live test, opt-in, reaches the real CDNs.
- The window is 1280 × 1200 so that the six tiers and Unranked are on screen together while dragging.
- `dragWithMouse` moves in small steps: SortableJS samples the pointer every 50 ms.
- Traces are recorded only when a failed test is retried.

## Scenarios

### `editor.spec.ts`

- Covers dragged from Unranked into tiers, and reordered.
- The same moves with the keyboard, the focus staying on the cover.
- Moves from the cover menu and from the details panel.
- Tiers edited, added and deleted; a tier dragged by its handle with its covers.
- PNG export: the covers are really drawn (pixels read back). JPEG export from *Share*.
- A cover that cannot be loaded: placeholder and warning.

### `library.spec.ts`

- Changes kept after a reload.
- Lists created, renamed, duplicated and deleted.
- A list shared as a file and imported by someone else, in a separate browser profile, by dropping it on the page.
- A file that is not a tierlist refused; an unknown list and the old editor address.
- Covers seen in the library can still be drawn in the export (see [the analysis](../../docs/history/COVER-CORS-CACHE-RCA.md)); the live variant runs it on the real CDNs.

### `search.spec.ts`

- Results of several sources merged without duplicates, one added from its preview.
- A result dragged into a tier, others added with the keyboard.
- A busy source named while the others still show their results.
- A work added by hand, with a cover from the computer, when nothing is found.

### `import.spec.ts`

- A public AniList list, into Unranked then by score.
- A MyAnimeList export by score, with the works left out named.
- The list exported as a spreadsheet.
