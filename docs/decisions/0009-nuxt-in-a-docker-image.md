# 0009: Nuxt in a Docker image

Status: accepted (3 Dec 2026)

## Decision

Nuxt and TypeScript, published as one Docker image that anyone can run on a server, with nothing else to install.

## Options rejected

- **React and Vite on Cloudflare**: ties the site to one provider's account; the site is likely to run on a friend's server.
- **Next.js, SvelteKit**: no advantage here over the framework the owner prefers.
