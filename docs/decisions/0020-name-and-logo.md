# 0020: Qichang, and a brush-written logo

Status: accepted (24 Dec 2026)

## Context

*TierMaker* was a working name, already used by a well-known tierlist site.

## Decision

- The site, the repository and the Docker image are called **Qichang**.
- The logo is the character 夯, the top tier in Chinese rankings, on a plain tile: light on black with the light theme, black on paper with the dark one. Its outline comes from the font Zhi Mang Xing (SIL Open Font License), so no font is loaded.
- The browser database keeps its first name, `tiermaker`: nobody sees it, and renaming it would hide the lists already saved.
- The notes of the versions already published keep the old name.

## Options rejected

- **Copying the lists into a renamed database**: code to keep for good and a risk for the lists, for a name nobody sees.
- **Mountains behind the character, or coloured tiles**: tried; the plain tiles read better in a browser tab.
