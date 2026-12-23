# 0014: A lighter image for big lists

Status: accepted (12 Dec 2026)

## Context

The PNG of a list of 1,000 works weighs 44 MB, more than chat apps accept.

## Decision

*Export image* saves a PNG, or a JPEG (quality 0.9) when the PNG would weigh over 8 MB, and says so. *Share* offers both formats. The same list weighs 7.9 MB as a JPEG.

## Options rejected

- **Always a JPEG**: small lists lose sharpness on titles for nothing.
- **Loading 16 covers at a time instead of 8**: measured, no gain.
