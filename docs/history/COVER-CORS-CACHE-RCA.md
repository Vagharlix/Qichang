# RCA: covers missing from the exported image after a visit to the library (before v0.1.0)

## Symptom

Opening the library, then a list, then exporting the image: covers shown on screen were replaced by placeholders in the export. Opening the list directly worked.

## Cause

AniList's CDN sends `Access-Control-Allow-Origin` only when the request carries an `Origin` header, that is when the `<img>` has `crossorigin`. The library showed the same covers without it. The browser cached that answer, without the CORS header, and served it again to the editor, whose images do ask for CORS: they were refused, so the canvas could not draw them.

## Fix

Every cover goes through `app/components/CoverImage.vue`, which sets `crossorigin` from the address. One address is always requested in the same mode, whatever the page.

## Why the tests missed it

The end-to-end tests answer the image requests themselves, and an intercepted answer skips the browser cache.

## Guards

- `library.spec.ts`, *covers shown in the library can still be drawn in the PNG export*: library, then editor, then export.
- The same test against the real CDNs, opt-in because it needs the network: `E2E_LIVE=1`. Run it for any change to covers or to the canvas.
- Rule: never a cover `<img>` outside `<CoverImage>`.
