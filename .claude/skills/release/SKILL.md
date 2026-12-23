---
name: release
description: Prepare a published TierMaker version (number, release notes, pull request to dev, following the Release workflow). Use when the owner asks to publish, ship or prepare a version ("fais une v0.4.0", "publie", "release").
---

# Publish a version

The `.github/workflows/release.yml` workflow publishes when a pull request that adds `docs/releases/X.Y.Z.md` is merged into `dev` (version read from `package.json`; nothing if the tag already exists), then moves `main` to the released commit. See [docs/architecture.md](../../../docs/architecture.md#release-pipeline).

## 1. Choose the number

- `MAJOR.MINOR.PATCH`: fixes only → `x.y.Z+1`; a new feature → `x.Y+1.0`; a break (lists or shared files an older version cannot open) → decide with the owner.
- Pre-release: `x.y.z-beta.N`, published from the Actions tab (*Run workflow*, tag), with its own notes file. It gets no `latest` tag and does not move `main`.

## 2. Write the notes (`docs/releases/X.Y.Z.md`)

- `git mv docs/releases/unreleased.md docs/releases/X.Y.Z.md`, complete it, then create an empty `docs/releases/unreleased.md` for the next changes. Never edit the file of a published version.
- **English**, no title, sections `### Added`, `### Changed`, `### Fixed`, only those that apply, in that order.
- One line per change, no final period, from the user's point of view: Added *Tier templates*; Changed *X now does Y*; Fixed = the defect (*Covers missing from the image of a big list*). No technical detail, no model name.
- Check it against `git log --oneline <last tag>..origin/dev` and the merged pull requests; list only what shows on the site or matters to whoever hosts it.

## 3. Bump the version

`package.json` → `version` (the only place).

## 4. Pull request and publication

- A `claude/*` branch, one commit `chore(release): vX.Y.Z`, a draft pull request to `dev` with the notes in its body.
- Green CI and the merge gate of [AGENTS.md](../../../AGENTS.md#reviewable-pull-requests). Tell the owner in French what the version changes, what was checked and what was not.
- The owner merges (or says "fusionne"). Then follow the *Release* run: `gh api "repos/Vagharlix/TierMaker/actions/workflows/release.yml/runs?branch=dev&event=push&per_page=3"`.

## 5. Check the publication

- The release: `gh api repos/Vagharlix/TierMaker/releases/tags/vX.Y.Z --jq .body` = the notes + `---` + `.github/release-install.md`.
- The image, without signing in: `docker pull ghcr.io/vagharlix/tiermaker:X.Y.Z`, the tags `X.Y` and `latest` on the same digest, both platforms (`docker buildx imagetools inspect`). Start it, wait for the health check, open `/`, `/lists` and `/about`.
- `main` moved: `gh api repos/Vagharlix/TierMaker/branches/main --jq .commit.sha` = `git rev-parse 'vX.Y.Z^{commit}'` after `git fetch --tags` (not for a pre-release).

## Known failures

- *Move main to the released commit* fails when `main` has a commit `dev` does not have: never force it, tell the owner.
- The monthly rebuild stops after 60 days without activity on the repository: run it by hand with the last tag.
