# 0017: `main` holds the published versions

Status: accepted (23 Dec 2026)

## Context

Since 5 Dec 2026 `dev` was GitHub's default branch and `main` stayed at the first commit.

## Decision

`dev` receives every pull request and may be unfinished. `main` is the last published version, always working: the *Release* workflow fast-forwards it to the released commit once the release is published, except for a pre-release. Nobody pushes to `main` or opens a pull request against it. It becomes GitHub's default branch once it holds a published version, so visitors see the code they can run.

## Options rejected

- **A pull request from `dev` to `main` at each release**: its merge commit, absent from `dev`, would block the next fast-forwards.
- **Only `dev`**: visitors see unfinished work.
