# 0018: Working rules separate from the reference

Status: accepted (23 Dec 2026)

## Context

`CLAUDE.md` mixed rules, code map, pitfalls, decisions and progress notes, read in full at every session and partly out of date.

## Decision

- `AGENTS.md` holds only the working rules; `CLAUDE.md` imports it.
- `CONTRIBUTING.md` holds the setup, the checks and the pull requests; `docs/architecture.md` the code map, the pipelines and the pitfalls.
- One dated file per decision in `docs/decisions/`, incident analyses in `docs/history/`, and a README per test suite.
- Planned work lives in GitHub issues.

## Options rejected

- **A single large file**: every session pays for the whole reference to read a few rules.
- **A progress section**: it duplicates issues and releases and goes stale.
