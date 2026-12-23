# 0003: No accounts: lists stay in the browser

Status: accepted (3 Dec 2026)

## Decision

No account, no server database. Lists live in the visitor's browser (IndexedDB); the exported file is the way to back them up, move them or share them.

## Options rejected

- **Accounts and online lists, later or from the start**: personal data to protect, a database to run and back up, for a site hosted on a friend's server.
- **Signing in to AniList or MyAnimeList** (private lists): needs a registered application and tokens to keep. Public lists and export files are enough.

## Consequences

The server holds nothing worth stealing. Clearing the browser's data deletes the lists: the site asks the browser to keep them and recommends exporting the ones that matter.
