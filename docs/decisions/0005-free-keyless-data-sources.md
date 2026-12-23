# 0005: Free data sources without a key

Status: accepted (3 Dec 2026, extended on 10 Dec 2026)

## Decision

- **AniList** for every category, from the visitor's browser.
- **RanobeDB** for light novels and **MangaUpdates** for web novels, through the server because they send no CORS headers.
- Since 10 Dec 2026, **Kitsu** for the anime only MyAnimeList lists (split seasons, specials), and **MangaUpdates** also for manga and manhwa. Together they found every work of two real MyAnimeList exports (338 anime, 68 manga).
- Each source is credited on the About page and in the exported image; RanobeDB data is for non-commercial use.

## Options rejected

- **NovelUpdates**: blocks automated requests.
- **WLNUpdates**: its site and API answered HTTP 500 at every try in December 2026.
- **Novel-Index**: no API, and its content is in French while the site is in English.
- **Anime-Planet**: no public API.
- **MangaDex**: forbids showing its covers from another site.
- **Jikan**: an unofficial copy of MyAnimeList; AniList already gives the MyAnimeList ids.
- **The MyAnimeList API**: needs a registered application and a key.
