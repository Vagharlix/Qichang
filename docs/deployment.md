# Deployment

Qichang is one Docker image, `ghcr.io/vagharlix/qichang`, for `linux/amd64` and `linux/arm64`. It needs no database and no secret: visitors' lists are saved in their own browsers. The server serves the site, relays MangaUpdates and RanobeDB requests (they cannot be called from a browser), and keeps a cache of cover images.

## Docker

```bash
docker run -d --name qichang -p 127.0.0.1:3000:3000 -v qichang-data:/app/.data --restart unless-stopped ghcr.io/vagharlix/qichang:latest
```

The site is then on port 3000 of this machine only: remove `127.0.0.1:` to open it to the local network (Docker publishes ports past the firewall). The image runs as the unprivileged `node` user and has a health check.

| Setting | Default | |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on inside the container. |
| `NUXT_IMAGE_CACHE_MAX_MB` | `1024` | Size cap of the cover cache. Past it, the oldest images are deleted. |
| `NUXT_TRUST_PROXY` | `false` | `true` behind a reverse proxy, so the per-visitor limits see each visitor's address. Never when port 3000 is reachable directly: the forwarded address could then be forged. |
| `/app/.data` | volume | Cover image cache (`img-cache/`, 30 days, `NUXT_IMAGE_CACHE_MAX_MB` at most). Can be deleted at any time. |

## Docker Compose with HTTPS (Caddy)

[`deploy/`](../deploy) holds a ready-made setup: Qichang behind [Caddy](https://caddyserver.com), which obtains and renews a Let's Encrypt certificate by itself.

1. Point a DNS record (for example `tierlists.example.com`) at the server, with ports 80 and 443 open.
2. Copy `deploy/compose.yaml` and `deploy/Caddyfile` to the server, and put your domain in the `Caddyfile`.
3. Start it:

   ```bash
   docker compose up -d
   ```

Behind another reverse proxy (nginx, Traefik…), forward the domain to port 3000 of the container and set `NUXT_TRUST_PROXY=true`. The proxy must replace any `X-Forwarded-For` sent by the visitor with the visitor's address (Caddy does by default; with nginx, `proxy_set_header X-Forwarded-For $remote_addr;`), and add `Strict-Transport-Security` on HTTPS.

Without a domain, the site also works over plain HTTP on a local network (`http://server-ip:3000`). Browsers are then more likely to evict saved lists when space runs low, so visitors should export the lists they care about.

## Updates

Each release publishes the tags `X.Y.Z`, `X.Y` and `latest`. To update:

```bash
docker compose pull
docker compose up -d
```

or, without Compose, `docker pull` the new tag and recreate the container with the same volume. Nothing is migrated on the server: lists stay in browsers, and their format is checked and repaired when they are opened.

Up to 0.3.1, the site was called TierMaker and its image `ghcr.io/vagharlix/tiermaker`, which gets no more updates. To move to the new image, keep the same address and port, so browsers find their lists again:

- With Compose: `docker compose down`, take the new `compose.yaml` and `Caddyfile` of `deploy/` (put your domain back in), then `docker compose up -d`.
- Without Compose: `docker rm -f tiermaker`, then the command above. The old volume only held covers: `docker volume rm tiermaker-data`.

Pin a version (`ghcr.io/vagharlix/qichang:0.4.0`) instead of `latest` to update only when you choose.

On the 3rd of each month, the image of the latest version is rebuilt on an up-to-date Node and Debian and published again under the same tags. Pull it once a month, for instance with this crontab line in the folder of `compose.yaml`:

```
30 5 4 * * docker compose pull -q && docker compose up -d
```

GitHub pauses scheduled workflows after 60 days without activity on the repository: the monthly rebuild then needs a manual run (Actions → Release → Run workflow, with the latest tag).

## Security

- **Nothing to steal on the server**: no account, no database, no secret. Lists stay in visitors' browsers.
- **Image proxy** (`/api/img`): HTTPS only, five known image hosts, no redirect, raster images only (no SVG), 5 MB and 10 s at most. The query string is dropped, so one cover is cached once. The cache is capped (`NUXT_IMAGE_CACHE_MAX_MB`).
- **Per-visitor limits** on `/api/*`: 1,000 requests in a burst then 600 a minute; 40 then 30 a minute for MangaUpdates and RanobeDB (about half their budget); 2,000 then 300 a minute for covers fetched from a CDN (covers already in the cache are not limited). Above that, the visitor gets a 429 with `Retry-After`, and imports wait instead of failing. Tested: MyAnimeList exports of 1,000 anime and 1,000 manga import in about 4 s each without reaching a limit.
- **Headers** on every page: a Content-Security-Policy (scripts from the site only, images from the site and the AniList and MyAnimeList CDNs, API calls to AniList and Kitsu only, no framing), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. HSTS comes from the HTTPS proxy (`deploy/Caddyfile`).
- **Shared files**: validated on import (200 MB a file, for backups, and 5,000 works a list at most); covers from other sites are dropped.

## Load on the sources

Searches and imports reach AniList and Kitsu directly from each visitor's browser, so AniList's rate limit (about 30 requests a minute) applies per visitor. MangaUpdates and RanobeDB requests go through the server, which caches them (searches for an hour, work pages for a day) and stays under 60 requests a minute per source; above that, visitors are asked to try again a moment later.

The data sources are free and run by volunteers: Qichang is meant for personal use and small groups of friends, not for a public service with heavy traffic. RanobeDB data is under the Open Database License, for non-commercial use.
