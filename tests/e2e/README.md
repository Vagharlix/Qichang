# End-to-end tests

The Playwright suite drives the real site in Chromium at desktop size. It keeps only what unit tests cannot see: dragging, the keyboard, IndexedDB across reloads, downloads, the canvas. The commands are in [CONTRIBUTING.md](../../CONTRIBUTING.md#run-the-checks).

## Environment

- CI runs it against the production build (`E2E_PREVIEW=1`), the only one that sends the Content-Security-Policy.
- **No network**: `helpers.ts` serves generated covers and each file answers AniList, Kitsu, MangaUpdates and RanobeDB itself. Only the live test, opt-in, reaches the real CDNs.
- The window is 1280 × 1200 so that the six tiers and Unranked are on screen together while dragging.
- `dragWithMouse` moves in small steps: SortableJS samples the pointer every 50 ms.
- Traces are recorded only when a failed test is retried.

## Selectors

A test finds an element by its `id` (a control that exists once: `#export-image`), a `data-*` attribute (one that repeats, or a state: `[data-tier-id]`, `[data-action="rename"]`, `data-state="saved"`) or its ARIA role, never by the wording of the interface, so that rewording a button breaks nothing. Two kinds of text remain:

- the test's own data: titles of works and lists, names of tiers;
- a message whose content is what the scenario proves: a spoken announcement, which source is busy and for how long. The element is still found by its `id` or role.

A button that opens a menu takes a `data-action`, never an `id`: the menu is named by the id its component gives the button. Submit buttons are found by the form they belong to: `[form="import-form"]`. The shared selectors are in `helpers.ts`.

## Scenarios

### `editor.spec.ts`

- Covers dragged from Unranked into tiers, and reordered.
- The same moves with the keyboard, the focus staying on the cover.
- Moves from the cover menu and from the details panel.
- Tiers edited, added and deleted; a tier dragged by its handle with its covers.
- Undo and redo of a drag, a removal, a deleted tier and a renaming, one step each, with the focus and the announcement; `Ctrl` + `Z` left to text fields; ignored during a drag and behind a window.
- PNG export: the covers are really drawn (pixels read back). JPEG export from *Share*.
- A cover that cannot be loaded: placeholder and warning.

### `library.spec.ts`

- Changes kept after a reload, even one made just before leaving the page.
- A list only looked at keeps its place in the library.
- Lists created, renamed, duplicated and deleted.
- A list shared as a file and imported by someone else, in a separate browser profile, by dropping it on the page.
- Every list backed up in one file, restored in a separate browser profile, then restored again: only the list deleted since comes back.
- A file that is not a tierlist refused; an unknown list and the old editor address.
- Covers seen in the library can still be drawn in the export (see [the analysis](../../docs/history/COVER-CORS-CACHE-RCA.md)); the live variant runs it on the real CDNs.

### `search.spec.ts`

- Results of several sources merged without duplicates, one added from its preview.
- A result dragged into a tier, others added with the keyboard.
- A duplicate revealed by the details of a work, never brought back by undo.
- A busy source named while the others still show their results.
- A work added by hand, with a cover from the computer, when nothing is found.

### `import.spec.ts`

- A public AniList list, into Unranked then by score, each import undone at once.
- A MyAnimeList export by score, with the works left out named.
- The list exported as a spreadsheet.
