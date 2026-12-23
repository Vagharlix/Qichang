# Contributing to TierMaker

Thank you for considering a contribution. This guide explains how to set up a development checkout, run the checks, and submit a change.

## Before you start

- Open an issue before a large behaviour or architecture change and wait for the owner's agreement.
- Keep each pull request to one coherent outcome. Do not mix it with unrelated refactors, renames, formatting or dependency updates.
- The owner may decline a change that does not fit the project, even a working one.
- [AGENTS.md](AGENTS.md) holds the working rules. [docs/architecture.md](docs/architecture.md) maps the code and lists the known pitfalls; [docs/decisions/](docs/decisions/) says why the site is the way it is.

## Set up a development checkout

Requirements:

- Node.js 22 (`.node-version`, 22.22.3 or newer) or 24, with pnpm through Corepack (`corepack enable`).
- Docker, only to build the image.

```bash
pnpm install
pnpm dev                      # http://localhost:3000
```

Lists of the development site live in the browser, like on any instance. *Try the sample* fills an empty library.

## Run the checks

These are the commands CI runs; [tests/unit/README.md](tests/unit/README.md) and [tests/e2e/README.md](tests/e2e/README.md) say what each suite proves.

```bash
pnpm lint                     # ESLint
pnpm typecheck                # app, server and tests, 0 errors
pnpm knip                     # unused files, exports and dependencies, 0
pnpm test                     # Vitest
pnpm build                    # production build, in .output/
E2E_PREVIEW=1 pnpm test:e2e   # Playwright against that build
docker build .                # the image
node --test .github/scripts/*.test.mjs   # the issue bot
```

Other ways to run the end-to-end tests:

```bash
pnpm test:e2e                 # against `nuxt dev`, started if no server listens on port 3000
E2E_PORT=3100 pnpm test:e2e   # against a server already running on that port
pnpm test:e2e -g "import"     # a single test
E2E_LIVE=1 pnpm test:e2e -g "real image CDNs"   # against the real cover CDNs (network)
```

## Pull requests

- Branch from `dev` and open the pull request against `dev`: `main` holds the last published version and only the *Release* workflow moves it. Check the target branch when opening it by hand, since GitHub proposes the default branch. Use a conventional title (`feat`, `fix`, `chore`, `docs`, `ci`, `style`, `refactor`, `test`, `perf`).
- Fill in [the template](.github/PULL_REQUEST_TEMPLATE.md): the problem and the change, the benefit, the scope and trade-offs, and the validation, with each command and its exact result, and what did not run and why.
- Include screenshots of visible changes (light and dark themes). An accessibility-affecting change carries the `accessibility` label.
- Update the documentation the change affects in the same pull request, and add a line to `docs/releases/unreleased.md` for a user-visible change.
- The README changes only when the owner asks.

## Releases

1. Bump `version` in `package.json`.
2. Write the notes of the new version in `.github/release-notes.md` (`### Added`, `### Changed`, `### Fixed`, one line per change).
3. Merge into `dev`. The *Release* workflow builds the image, publishes it and creates the GitHub release `vX.Y.Z`. A version already released is skipped.

The pipeline is described in [docs/architecture.md](docs/architecture.md#release-pipeline).

## README screenshots

`scripts/readme-screens.mjs` drives a running server with real data (a made-up MyAnimeList export of well-known series, real searches) and saves the images of `docs/assets/`. It needs the network.

```bash
pnpm build
node .output/server/index.mjs &
node scripts/readme-screens.mjs   # BASE_URL=http://localhost:3000 OUT_DIR=docs/assets
```

## Reporting bugs

Open an issue and fill in every section of the template: the problem, the debug log (version of the image, browser, category of the list), why it is a problem, and the ideal solution. An issue with a missing or empty section is closed automatically; fill it in and reopen it. Never include private information (names, email addresses, your own lists).
