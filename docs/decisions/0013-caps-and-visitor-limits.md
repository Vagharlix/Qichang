# 0013: Caps and per-visitor limits

Status: accepted (12 Dec 2026)

## Context

A security review before hosting the site around the clock found a cover cache that never emptied, a search cache that grew in memory, and no limit per visitor.

## Decision

- The cover cache is capped (1 GB by default, 30 days), the search cache too (20 MB).
- Requests to `/api/*` are limited per visitor. Covers already in the cache are not counted, and the limits let a list of 1,000 works import and export without a refusal. Past them, an import waits instead of failing.
- Security headers on every response in production.
- Examples publish port 3000 on the machine itself only.

## Options rejected

- **Tighter limits**: those of v0.2.1 allowed 400 covers in a burst, and the image of a big list lost some of its covers. Raised in v0.2.2.
