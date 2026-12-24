# 0019: One backup file for every list

Status: accepted (24 Dec 2026)

## Context

Lists live in one browser only ([0003](0003-no-accounts.md)): clearing the site's data deletes them. Keeping a copy meant exporting each list on its own.

## Decision

*Back up all* in *My tierlists* downloads every list in one `.json` file. It is opened with *Import file* or dropped on the page, like a shared list. Restoring only adds: a list already there with the same content is left out, and a list changed since the backup is kept next to the version of the backup.

## Options rejected

- **Replacing the lists with those of the backup**: opening an old file by mistake would erase the work done since.
- **Always adding every list**: each restoration would duplicate the whole library.
- **A separate *Restore* button**: one more button for the same gesture; the file says what it is.
- **A backup on the server**: needs accounts and a database.
