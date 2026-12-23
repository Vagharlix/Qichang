## Problem and change
<!-- The problem, then the resulting behavior. Link the related issue if there is one. -->

## Benefit
<!-- How this helps when using the site (searching, ranking, importing, sharing…), with a concrete example. For a fix or documentation: how it improves the current workflow. -->

## Scope and trade-offs
<!-- Why this is the smallest useful change. Any new setting, dependency or maintenance, and why the benefit justifies it. What is left out on purpose. -->

## Validation
<!-- Each check that ran and its exact outcome; relevant checks that did not run, and why. Never tick a check that did not run. -->
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm knip`, `pnpm test`
- [ ] E2E: `pnpm build && E2E_PREVIEW=1 pnpm test:e2e` (or the targeted spec), or left to the CI
- [ ] Docker image built and started, for a change to the `Dockerfile` or `deploy/`
- [ ] Screenshots of visible changes (light and dark themes)
- [ ] Before and after measurements for changes that may affect speed
- [ ] Simplification pass over the whole diff and `git diff --check`

## Checklist
- [ ] I have read [CONTRIBUTING.md](https://github.com/Vagharlix/TierMaker/blob/dev/CONTRIBUTING.md) and the documentation of the area changed.
- [ ] I understand the owner may decline a change that does not fit the site, however well it is made.
- [ ] Accessibility (colour, contrast, focus, keyboard, screen reader, motion, font size, themes): labelled `accessibility`, with screenshots of both themes
