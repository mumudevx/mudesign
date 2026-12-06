---
name: library
description: Browse and manage the mudesign knowledge library — list entries by scope or type, search it, show an entry, remove user entries, validate example metadata and rebuild indexes. Use when the user asks what mudesign knows, wants to find or remove a library entry, or the search index needs rebuilding.
argument-hint: "[list | search <query> | remove <id> | validate | rebuild]"
---

# /mudesign:library — browse and manage the library

**Language:** talk to the user in their language. Show entry titles as they are.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`.

Request: $ARGUMENTS

## Scopes

- **bundled**: ships with the plugin (`${CLAUDE_PLUGIN_ROOT}/library`). Read-only; updated with the plugin.
- **global**: `~/.mudesign/library`. The user's own library, shared by all projects.
- **project**: `<project>/.mudesign/library`. This project only.

Search looks in all three unless told otherwise. Without the embedding model, search runs in keyword mode, which the output shows as `mode`.

## Actions

- **List:** `library list [--scope s] [--type t] --json`. Present it grouped by scope and type, with counts first, then titles. Long lists: show the first 20 and say how to filter.
- **Search:** `search "<query>" [--type t] [--tags a,b] [--scope s] --k 8 --json`.
  - Show the title, type, scope, a one-line snippet and the path for each result.
  - Offer to open an entry: read the file, show an example's screenshot, summarise it.
- **Remove:** `library remove <id> --scope global|project --json`.
  - Bundled entries cannot be removed.
  - Confirm with the user first, showing the entry's title and path. The index is rebuilt automatically.
- **Validate:** `library validate [--scope s] --json` checks every example's `meta.json` against the schema.
  - Explain any errors in plain words and offer to fix the metadata. Write a better `when_to_use` if one is vague.
- **Rebuild:** `index build --scope <s> --json`, with `--force` to re-embed everything. Needed after editing library files by hand or switching the model (`/mudesign:setup model …`).
  - Never use `--write-bundled`. That is for plugin maintainers.

## Status

If the user asks how the library is doing, run `doctor --json` and report:
- search mode (hybrid or keyword) and the model,
- entries and chunks per scope,
- any stale index.

For adding new material, point to `/mudesign:ingest`.
