Big lists and the request limits of 0.2.1. Tested with MyAnimeList exports of 1,000 anime and 1,000 manga: each is read in about 4 s and added in about 4 s without reaching a limit, and the PNG export of the 1,000 anime draws every cover.

### Changed

- Covers already in the server's cache no longer count toward a visitor's request limits, and a visitor may fetch 2,000 uncached covers at once (then 300 a minute). The PNG export of a very big list gets every cover.
- A MyAnimeList manga import looks up to 200 missing works on MangaUpdates (25 before). When the server asks to slow down, the import waits and shows how long instead of giving up.
