<p align="center">
  <img src="public/favicon.svg" width="128" alt="TierMaker logo: coloured tier bars on a violet tile">
</p>

<h1 align="center">TierMaker</h1>

<p align="center">
  <b>Rank the anime, manga, manhwa and light novels you have read and watched, in tierlists of your own.</b><br>
  Search four databases at once, drag covers into tiers, import your AniList or MyAnimeList list, and export a picture to share. No account needed.
</p>

<p align="center">
  <a href="https://github.com/Vagharlix/TierMaker/releases/latest"><img alt="Latest version" src="https://img.shields.io/github/v/release/Vagharlix/TierMaker?label=version&color=8b5cf6"></a>
  <a href="#host-it-in-30-seconds"><img alt="Docker image for amd64 and arm64" src="https://img.shields.io/badge/docker-amd64%20%C2%B7%20arm64-222637"></a>
  <a href="#four-categories"><img alt="4 categories" src="https://img.shields.io/badge/categories-4-8b5cf6"></a>
  <a href="#your-lists-stay-with-you"><img alt="No account" src="https://img.shields.io/badge/account-none-222637"></a>
  <a href="https://github.com/Vagharlix/TierMaker/actions/workflows/checks.yml"><img alt="Build" src="https://img.shields.io/github/actions/workflow/status/Vagharlix/TierMaker/checks.yml?branch=dev&label=build"></a>
</p>

<p align="center">
  <a href="#host-it-in-30-seconds">Host</a> ·
  <a href="#features">Features</a> ·
  <a href="#first-steps">First steps</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="https://github.com/Vagharlix/TierMaker/issues">Report a bug</a>
</p>

<p align="center">
  <img src="docs/assets/hero.jpg" width="900" alt="An anime tierlist from S to F filled with covers, under the summary of Fullmetal Alchemist: Brotherhood">
</p>

## Host it in 30 seconds

TierMaker is a website you run yourself, from one Docker image (`linux/amd64` and `linux/arm64`, so a Raspberry Pi works too):

```bash
docker run -d --name tiermaker -p 127.0.0.1:3000:3000 -v tiermaker-data:/app/.data --restart unless-stopped ghcr.io/vagharlix/tiermaker:latest
```

Then open http://localhost:3000. To update, pull the new image and recreate the container: the lists live in each visitor's browser, the volume only keeps a cache of cover images. `127.0.0.1:` keeps the site on this computer; Docker would otherwise open the port to the whole network, past the firewall.

To put it online with HTTPS behind Caddy, see [Deployment](docs/deployment.md).

## Features

### Four categories

One tierlist ranks one kind of work:

- **Anime**: series, films, OVAs and ONAs, Chinese donghua included.
- **Manga**: Japanese comics.
- **Manhwa / Manhua / Webtoon**: Korean, Chinese and Taiwanese comics.
- **Light novel / Web novel**: Japanese light novels, Chinese and Korean web novels.

Make as many lists as you want, rename them, duplicate them, and shape the tiers at any time: rename them, recolour them, add or delete them, and drag them into another order.

### Search four databases, without duplicates

<p align="center">
  <img src="docs/assets/search.jpg" width="900" alt="A light novel tierlist with a search for The Apothecary Diaries in the side column: one result, found on AniList, RanobeDB and MangaUpdates, with its summary">
</p>

Type a title and results come from **AniList**, and also from **Kitsu** for anime, **MangaUpdates** for manga, manhwa and novels, and **RanobeDB** for light novels. A work found in several places shows up once, with links to each of them. Select a result to read its summary, genres and status before adding it, or drag its cover straight into a tier. Works already in your list are marked and cannot be added twice. If no source knows a work, add it by hand as a last resort: a title, and a cover from your computer if you like.

### Drag or type

The search, the details of the selected work and *Unranked* stay in a column next to the tiers, so any cover can be dragged into any tier at any time, even after importing hundreds of works. Everything also works with the keyboard: <kbd>/</kbd> goes to the search box, <kbd>1</kbd>–<kbd>9</kbd> send the focused cover to that tier, <kbd>0</kbd> back to *Unranked*, <kbd>Alt</kbd> + arrows move it around. A right-click opens a menu with the same actions.

Changed your mind? <kbd>Ctrl</kbd> + <kbd>Z</kbd> undoes the last change and <kbd>Ctrl</kbd> + <kbd>Y</kbd> redoes it (<kbd>⌘</kbd> on a Mac), or use the two buttons above the tiers. It goes back up to 100 steps, and takes back a deleted tier or a whole import at once.

### Import your AniList or MyAnimeList list

<p align="center">
  <img src="docs/assets/import.jpg" width="420" alt="The import window: 24 works found in a MyAnimeList export, placed in tiers by score">
</p>

Type your AniList username (public lists, no sign-in) or choose the export file of your MyAnimeList list. Works AniList does not know are looked for on Kitsu and MangaUpdates. Pick the statuses to include, then put everything in *Unranked* to rank it yourself, or let your scores place the works in the tiers.

### Share a file or a picture

<p align="center">
  <img src="docs/assets/export.jpg" width="450" alt="The exported picture of an anime tierlist, with the data sources credited at the bottom">
</p>

No link to create and no account: *Share* downloads a file to send.

- **Tierlist file (.json)**: your friend opens it with *Import file* in *My tierlists* (or drops it on that page) and gets the whole list, to look at or rank their own way.
- **Image** to post anywhere, with or without the *Unranked* row (*Export image*). It is a PNG, or a JPEG about 5 times lighter when the PNG would weigh over 8 MB (a 1,000-cover list: 8 MB instead of 44 MB). *Share* offers both formats if you want one in particular.
- **Spreadsheet (.csv)** with tiers, ranks, titles and ids.

### Your lists stay with you

No account, no cookies, no ads, no tracking. Lists are saved in your browser as you go, and never sent to the server. *Back up all* in *My tierlists* puts every list in one file, to keep a copy or move to another computer. The site only relays what browsers cannot fetch themselves: MangaUpdates and RanobeDB searches and summaries, and covers.

### Made for computers

TierMaker is made for a computer screen, with a mouse and a keyboard. Light and dark themes follow your system.

## First steps

1. **Open *My tierlists*** and create a list, or try the sample to see how it works.
2. **Search** for a work in the column next to the tiers and drag its cover into a tier, or select it and choose a tier.
3. **Import** your AniList or MyAnimeList list with *Import list*, if you keep one.
4. **Arrange** the tiers: click a tier's label to rename it, change its colour, add or remove tiers; drag its handle to move it.
5. **Share** it: *Export image* for a picture, *Share* for the file a friend can open.

<p align="center">
  <img src="docs/assets/library.jpg" width="900" alt="The list of tierlists: light novels and anime">
</p>

## FAQ

<details>
<summary><b>Where are my lists, and how do I move them to another device?</b></summary>

In the browser you made them in (IndexedDB). Clearing the site's data deletes them. To keep a copy or use them elsewhere, click *Back up all* in *My tierlists*: it saves every list in one file. Open that file with *Import file*, in this browser or on the other device: the missing lists come back, and nothing is replaced.
</details>

<details>
<summary><b>My AniList list cannot be imported</b></summary>

Only public lists can be read: the import does not sign in to AniList. Check the username, and that your list is not set to private in AniList's settings.
</details>

<details>
<summary><b>How do I get my MyAnimeList export file?</b></summary>

On MyAnimeList, open [Export lists](https://myanimelist.net/panel.php?go=export), export your anime or manga list, and choose the downloaded `.xml.gz` file in TierMaker (no need to extract it). The works are then found on AniList, which knows most of them, and the others on Kitsu and MangaUpdates.
</details>

<details>
<summary><b>How does placing by score work?</b></summary>

Your lowest and highest scores are split evenly between the tiers. With MyAnimeList scores from 5 to 10 and six tiers, a 10 goes to S, a 9 to A, and so on down to F. Works without a score go to *Unranked*. The import window shows the ranges before anything is added.
</details>

<details>
<summary><b>A work is missing from the search</b></summary>

Search by another title: English, romaji or the original one. Results come from AniList, plus Kitsu for anime, MangaUpdates for manga, manhwa and novels, and RanobeDB for light novels. Doujinshi and comics from outside Asia are not covered. If it is still missing, *Add it by hand* under the results: give it a title, and a cover from your computer if you like.
</details>

<details>
<summary><b>A cover is a coloured box with a title in the picture</b></summary>

Its image could not be loaded when the picture was made (the source was down, or the image no longer exists). The export tells you how many were missing; try again later.
</details>

<details>
<summary><b>Can I host it without a domain or HTTPS?</b></summary>

Yes, it works over plain HTTP on a local network. Browsers may evict the saved lists more easily on a site without HTTPS, so keep a backup (*Back up all* in *My tierlists*).
</details>

## Report a bug or suggest an idea

Open an [issue](https://github.com/Vagharlix/TierMaker/issues) with a screenshot, your browser, and the version of the image you run.

## Documentation

- [Deployment](docs/deployment.md): Docker, Docker Compose, HTTPS with Caddy, updates.
- [Contributing](CONTRIBUTING.md): set up a checkout, run the tests, publish, retake the README screenshots.
- [License](LICENSE): the code is under the MIT License. Work data, covers and trademarks belong to their owners.

## Built with AI

TierMaker was created with the help of AI.

I reviewed every plan and set the direction for how the website works.

The logo was made with code. If you are an artist and want to contribute to open source, feel free to make a real one.

## Credits

- Anime, manga, manhwa and novel data and covers: **[AniList](https://anilist.co)**.
- Light novel data and covers: **[RanobeDB](https://ranobedb.org)**, under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), for non-commercial use.
- Manga, manhwa and novel data and covers: **[MangaUpdates](https://www.mangaupdates.com)**.
- Anime data and covers: **[Kitsu](https://kitsu.app)**.
- List imports: **[MyAnimeList](https://myanimelist.net)** export files.
- Built with **[Nuxt](https://nuxt.com)**, **[Nuxt UI](https://ui.nuxt.com)**, **[SortableJS](https://sortablejs.github.io/Sortable/)** and **[Dexie](https://dexie.org)**.

---

<sub>For personal use. TierMaker is an unofficial fan project, not affiliated with, sponsored or endorsed by AniList, Kitsu, MyAnimeList, MangaUpdates or RanobeDB. Covers, titles and summaries belong to their owners and are shown as provided by these sources. "TierMaker" is a working name.</sub>
