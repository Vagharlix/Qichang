# 0006: Imports: AniList by name, MyAnimeList by file

Status: accepted (3 Dec 2026, confirmed on 10 Dec 2026)

## Decision

- A public AniList list is imported from its user name, a MyAnimeList list from the file its export page gives.
- The import offers two placements: everything in Unranked (default), or by score.
- Nothing disappears silently: the review names or counts what is left out.

## Options rejected

- **A MyAnimeList list from its user name**: needs a registered application, and the export file covers the need.
- **Placing by score by default**: ranking by hand is the point of the site; placing by score stays one click away.
