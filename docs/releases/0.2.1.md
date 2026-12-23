Security fixes for running TierMaker on a server around the clock.

### Changed

- The cover cache on disk is capped at 1 GB (`NUXT_IMAGE_CACHE_MAX_MB`): past it, the oldest images are deleted. Images older than 30 days are fetched again.
- The image proxy ignores the query string of a cover address, so each cover is cached once.
- Search results from MangaUpdates and RanobeDB are kept in a store of fixed size (20 MB) instead of growing with every search.
- Each visitor has request limits on the server's API. One visitor can no longer use up the MangaUpdates or RanobeDB budget for everyone. Behind a reverse proxy, set `NUXT_TRUST_PROXY=true` (already set in `deploy/compose.yaml`).
- Every page is sent with security headers: Content-Security-Policy, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. `deploy/Caddyfile` adds HSTS.
- Covers in an imported tierlist file are kept only when they come from a known image host. A cover from another site would tell that site who opens the list.
- The example `docker run` command and `compose.yaml` publish port 3000 on this machine only (`127.0.0.1:3000:3000`). Docker opens published ports past the firewall.
- `deploy/compose.yaml` caps the app's memory at 512 MB.
- On the 3rd of each month, the image of the latest version is rebuilt on an up-to-date Node and Debian.

### Fixed

- A failed write to the image cache (full disk) no longer fails the request: the cover is still shown.
