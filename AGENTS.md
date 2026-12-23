# AGENTS.md

These instructions apply to the entire repository.

TierMaker (a provisional name) is a website for personal tierlists of anime, manga, manhwa / manhua / webtoons and light / web novels, for computers only: Nuxt 4 (Vue 3, TypeScript strict), Nuxt UI 4, Tailwind 4, Pinia and Dexie in the browser, Nitro on the server, shipped as one Docker image. No accounts and no server database: lists live in the visitor's browser. The owner decides, reviews and merges.

## Working agreement

- Never edit `README.md` (the repository root README) unless the owner explicitly asks for that change. Leave it out of every other pull request, including docs updates and releases; describe user-visible changes in the release notes or `docs/` instead.
- Deliver every repository change through a pull request into `dev` from a dedicated `claude/*` branch, created from an up-to-date `origin/dev`, never from `main`. Never push changes directly to `dev`. `main` always holds the code of the last published version: only the *Release* workflow moves it; never push to it or open a pull request against it. Never force-push `dev` or `main` or rewrite their history. Do not stop at a local commit or branch: push it and open the pull request as a draft.
- Merge only when the owner explicitly says so ("fusionne"), and only once the merge gate below is met. Before a merge or a publication, summarize for the owner what changes, what was checked and what was not, then ask.
- Keep each pull request to one coherent outcome that can be understood, tested, and reviewed independently. When a piece of work needs several pull requests, each one says in which order to merge them.
- Commit frequently in small, coherent units with conventional messages (`feat`, `fix`, `chore`, `docs`, `ci`, `style`, `refactor`, `test`, `perf`). Prefer a failing focused test followed promptly by its implementation commit when test-first work is practical.
- Prefer the smallest straightforward change that satisfies the request and fits the existing architecture.
- Prefer established, maintained libraries for standard functionality over implementing it from scratch; check existing dependencies first (VueUse, Nuxt UI, Zod) and keep custom code focused on application-specific integration.
- Do not mix requested work with drive-by refactors, renames, formatting churn, dependency updates, or unrelated cleanup.
- Deduplicate an invariant or algorithm when two places genuinely need the same behavior; do not introduce a framework for a one-off.
- Read `CONTRIBUTING.md` and the relevant architecture or test documentation before changing an unfamiliar area, including the [known pitfalls](docs/architecture.md#known-pitfalls).
- Propose a large behavior or architecture change to the owner (message or issue) and wait for approval before writing it. Record the owner's decisions in `docs/decisions/`, dated, with the options rejected; do not reopen one without new evidence.
- Update the documentation a change affects in the same pull request: `docs/`, the test READMEs, `CONTRIBUTING.md`, and `docs/releases/unreleased.md` for a user-visible change.
- Never commit secrets. The site needs none: a feature that would need one is a large change.
- Never write the owner's name or other personal details (email address, real names) anywhere: files, code comments, test data, commit messages, issues, pull requests, release notes. Say "the owner"; in tests use neutral placeholders (`Zoé`, `player@example.com`). Before pushing, check the diff and the pull request text, and never quote the name in a command or a report shown there.
- Never name a third-party project as the inspiration for a rule or a feature: describe what it brings. Data sources and dependencies are named and credited.
- Never write a model name in a commit, a pull request, the code or the README.
- Languages: reply to the owner in French. The site's interface is in English, with its vocabulary: *tierlist*, *tier*, *Unranked*, *cover*, *work*, *list*. Documentation, templates and release notes are in English; code comments are in French.

## Scope, tests, and guards

- Implement the requested behavior rather than hypothetical adjacent requirements.
- Before building a feature request, check whether an existing feature already achieves it: the keyboard shortcuts, the cover menu, list settings, duplicating a list, the *Share* menu, the imports, adding by hand. If it can, do not build it; answer with how to do it instead.
- Do not add speculative abstractions, fallbacks, compatibility layers, validation, resource limits, or safety guards. A new guard should address an explicit requirement, a reproducible failure, or a documented invariant, and its reason should be clear in the pull request.
- Do not add broad or extensive test coverage by default. Add a focused regression test when behavior changes or a bug needs to stay fixed; do not duplicate coverage already provided by a suitable suite.
- Non-trivial logic goes in a pure, tested function (`app/utils/`, `shared/utils/`, `server/utils/`); components stay thin. End-to-end tests keep only what unit tests cannot see.
- End-to-end tests target `id`s, `data-*` attributes and ARIA roles, never interface text. Add a new or changed scenario before its implementation, with a fixed name and its planned assertions, so a path that never runs cannot look like a passing suite.
- No test reaches the network, except the opt-in live test (`E2E_LIVE=1`).
- Never skip, disable or quarantine a test to get a green run. A timeout too short for the CI runner is lengthened; the code is not "fixed" for it.

## Accessibility

- Changes to colour, contrast, focus or keyboard navigation, screen-reader semantics (roles, ARIA labels), motion, or font sizing affect accessibility. Open them with the `accessibility` label and screenshots of both themes (light and dark), at desktop width: the site has no phone layout ([decision 0010](docs/decisions/0010-computers-only.md)).
- Every pointer action has a keyboard equivalent, and every move is announced (`store.announcement`, an `aria-live` region).

## List contract

- One list holds one category, and a work appears once in it, even when two sources describe it. `sameWork` (`app/utils/search/merge.ts`) decides what "the same work" is; do not compare works another way.
- A list is a `TierList` (`shared/types/tierlist.ts`, `schemaVersion: 1`), the same in IndexedDB and in a shared `.json` file. Everything read from outside the running page goes through `parseTierList` (`shared/schemas/tierlist.ts`), which repairs what it can. Files already shared must keep opening: a new field is optional or has a default; anything else needs a new `schemaVersion` and a migration.
- The open list changes only through the store (`app/stores/tierlist.ts`), which saves it, and through the pure operations of `app/utils/tierlistOps.ts`.
- An import never drops a work silently: whatever it leaves out is named or counted in the review.

## Trust boundaries

- Every source is declared once, in `shared/utils/sources.ts`, with its image host and the origin the browser may call; the accepted image hosts and the Content-Security-Policy (sent in production only) derive from it. A host missing there works in development and is blocked in production. The `add-source` skill holds the steps to add a source.
- The server fetches only fixed hosts, built from validated ids and search terms; `/api/img` accepts only listed hosts, over HTTPS, raster images, with a size cap and no redirect.
- Per-visitor limits live in `RATE_RULES` (`server/utils/rateLimit.ts`), per-source budgets in `server/utils/upstream.ts`. A change to them is checked against an import and an image export of 1,000 works.
- Text from a source or a shared file is rendered as text, never as HTML (`plainText`).
- Respect each data source's terms: a neutral User-Agent without personal data, the source's rate limit, its credit on the About page and in the exported image. AniList and Kitsu are called from the visitor's browser, MangaUpdates and RanobeDB through the server.

## Repository map

- `app/` is the front end's source: `pages/`, `components/` (`tier/`, `search/`, `import/`, `library/`), `composables/`, `stores/tierlist.ts`, `utils/` (pure logic, IndexedDB, exports, `search/` clients, `import/`).
- `shared/` holds the types, the list schema and the helpers used by both the app and the server.
- `server/` holds the Nitro routes: cover proxy, MangaUpdates and RanobeDB.
- `tests/unit/` holds the Vitest suites, `tests/e2e/` the Playwright suite; their READMEs say what each proves ([unit](tests/unit/README.md), [end-to-end](tests/e2e/README.md)).
- `deploy/` holds the ready-made HTTPS setup for a server, `scripts/` the README screenshots.
- [docs/architecture.md](docs/architecture.md) maps the code, the CI and the release pipeline.
- Generated files change only through their script: `docs/assets/*.jpg` (`scripts/readme-screens.mjs`), `pnpm-lock.yaml`.
- Component files are PascalCase; Nuxt prefixes them with their folder (`components/library/NewListModal.vue` is `<LibraryNewListModal>`).

## Validation

Run the narrowest existing checks that exercise the change; `CONTRIBUTING.md` lists the commands.

- Documentation-only changes: inspect the rendered Markdown, links, and final diff; code tests are not required.
- Every code change: `pnpm lint`, `pnpm typecheck` (0 errors, tests included), `pnpm knip` (0 unused files, exports or dependencies; a symbol used only in its own file is not exported), `pnpm test`.
- Editor, library, search, import or export changes: the affected Playwright spec, then the whole suite against the production build (`E2E_PREVIEW=1`), the only one that sends the Content-Security-Policy.
- Data source changes: the mapper's unit tests on a real response, and a search and an import against the real source.
- Cover or canvas changes: the live test too (`E2E_LIVE=1`): intercepted requests hide the browser cache.
- `Dockerfile` or `deploy/` changes: build the image, start it, wait for the health check, open the pages.

Do not claim a check that was not run. Report each command and its exact outcome in the pull request, and each relevant check that did not run with the reason.

## Diagnostics coverage

- A failure the visitor can act on is shown with its cause: which source did not answer and when to try again, which covers are missing from an export, which works an import left out. Keep these current when a feature or a source changes.
- Keep each diagnostic independent, so one source that fails leaves the others usable.
- Never put tokens, secrets, email addresses, user names or list content in a log, an error message or a request to a third-party service. The user name typed for an AniList import goes to AniList only.

## Performance

- Benchmark changes that may affect speed on representative inputs and the production build: a list of 1,000 works (import, editor, image export), real sources for searches. Compare before and after under the same conditions, with several samples. Documentation-only changes do not need benchmarks.
- Prioritize speed issues introduced or worsened by the change. Fix measured in-scope regressions before merging, then repeat the benchmark and relevant correctness tests; do not stop at reporting the slowdown.
- Prefer small fixes for demonstrated unnecessary work. Do not hide performance problems with arbitrary product caps or expand the task into speculative optimization.
- Record the command or reproducible setup, compared revisions, input size, environment, repeated-sample results, and limitations in the pull request. Do not claim a speedup from a single noisy run.

## Releases

- The `release` skill holds the steps. Notes go in `docs/releases/X.Y.Z.md`: `### Added`, `### Changed`, `### Fixed`, one line per change from the user's point of view, without technical detail. Never edit the notes of a published version.
- Merging the notes into `dev` publishes the version (tag `vX.Y.Z`): ask the owner first. Then check the release, the image, and that `main` is at the commit of the tag.
- `main` moves only once the version is published, never for a pre-release or after a failed build. Never open a pull request from `dev` to `main`: its merge commit, absent from `dev`, would block the next moves.

## Reviewable pull requests

Before opening the pull request:

- Perform a simplification pass over the complete diff (`/simplify`). Look for code that can be removed or replaced by existing helpers, composables and Nuxt UI components; do not force reuse across genuinely different boundaries. Summarize the result in the pull request.
- Self-review `git diff --check` and the complete branch diff against its base, and run `/code-review` for bugs.
- Remove accidental generated files, debug logging, and unrelated edits.
- Use a clear conventional title and a body following `.github/PULL_REQUEST_TEMPLATE.md`: the problem, the chosen behavior, the important implementation details, and the validation performed.
- Include screenshots for visible UI changes and call out intentional generated updates (README screenshots, lockfile).

Before merging a pull request:

- Require successful completed CI checks (`checks`, `docker`, `e2e`) and a clean merge state for the exact head SHA.
- Fix every substantive review finding and resolve every review thread.
- Query SonarQube Cloud directly for the pull request and require zero unresolved issues, zero security hotspots, and zero new-code duplication. A green quality-gate check alone is insufficient when it still reports issues.
- Re-run the gate after every follow-up commit, including documentation-only fixes, then squash-merge through GitHub with a neutral title and message, and start again from an up-to-date `dev`.
- After the merge, nothing of the pull request stays open: GitHub closes it and deletes its head branch (the repository's *Automatically delete head branches* setting). A pull request whose content reached `dev` through another one is closed with a comment naming that one.

A Dependabot pull request that starts from an old base or rewrites the whole lockfile is redone on a fresh branch with a minimal lockfile diff (compare the versions), then the original is closed with a link to the new one.
