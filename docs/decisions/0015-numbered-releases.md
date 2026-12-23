# 0015: Numbered releases

Status: accepted (5 Dec 2026)

## Decision

Each version is a GitHub release `vX.Y.Z` with English notes (*Added*, *Changed*, *Fixed*) and a public Docker image for amd64 and arm64. A version is published by merging its notes. The image of the last version is rebuilt every month on up-to-date base images.
