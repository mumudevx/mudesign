---
name: ingest
description: Add a source to the mudesign knowledge library — a PDF, an EPUB book, a Markdown note, a web article URL, a UI example (code plus metadata and optional screenshot), a picture of a UI the user likes (screenshot or saved image, described in a note Claude writes), or a live-site reference (measured type, colour and spacing plus screenshots, with observations written by Claude) — into the global library or this project's library. Use when the user wants mudesign to learn from a document, article, site or snippet they like.
argument-hint: "<file | image | url | folder> [global | project]"
---

# /mudesign:ingest — add to the knowledge library

The library is what mudesign consults while designing. Good entries are specific and say when they apply. Five well-described examples beat fifty unlabelled ones. Your job is to bring the source in cleanly and describe it well.

**Language:** talk to the user in their language. Library text you write yourself (titles, `when_to_use`, observations) is in English, so it stays consistent with the rest of the library; semantic search still finds it from any language.

**Plugin root:** `${CLAUDE_PLUGIN_ROOT}`. The engine is `node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" <command> --json`. Run `doctor --json` first:
- PDF, EPUB, URL and site ingest need the engine packages, and site ingest also needs the browser. If they are missing, point to `/mudesign:setup`.
- Without the model, entries are still searchable by keyword.

Source: $ARGUMENTS

## Scope

- **global** (`~/.mudesign/library`) is the default. It is shared by all projects and survives plugin updates.
- **project** (`<project>/.mudesign/library`) is for references that only matter here, such as a client's brand guide or a competitor's site.

Ask only if it is unclear from context. A brand PDF for this client goes in the project; a general typography article goes global.

## By source type

**Markdown or PDF**
```
ingest md <file> --scope global --title "…" --topics a,b --json
ingest pdf <file> --scope global --title "…" --topics a,b --json
```
Read enough of the source to give it an accurate title and 3–6 topics. Passages that are not prose (type specimen pages, indexes, contents pages with leader dots, lone page numbers) are left out of the search index automatically; the result's `index.skipped` says how many. The stored source file keeps the full text. PDFs are converted to text page by page. Say if a PDF yielded little text (it may be a scan); OCR is not supported.

**EPUB book**
```
ingest epub <file> --scope global --title "…" --topics a,b --json
```
Prefer the EPUB when the user has both formats of a book. An EPUB keeps the chapter and section headings, so the text is split along the book's own structure; a PDF only gives text page by page, with headings lost and multi-column pages sometimes out of order. Title, author and language are read from the book. The result reports chapters and word count. DRM-protected books cannot be read; say so and ask for a DRM-free copy.

**A folder of files**: ingest each PDF, EPUB and Markdown file in it one at a time, choosing the command by extension. Report at the end which were added and which failed, with the reason (scanned PDF, DRM).

**Web article (URL)**
```
ingest url <url> --scope global --topics a,b --json
```
The readable content is extracted and converted to Markdown with its source URL. Use this for articles and documentation, not for sites whose look the user likes (that is a site reference).

**UI example**: code the user wrote or has the rights to.
1. Ask, or work out, the details needed for `meta.json`. The schema is at `${CLAUDE_PLUGIN_ROOT}/engine/schema/meta.schema.json`.
   - `type`: one of `typography-pairs`, `palettes`, `components`, `sections`, `pages`, `motion`.
   - `name`.
   - `tags` with the facets `style`, `industry`, `tone`, `density`.
   - `when_to_use`, `when_not_to_use`, and optionally `summary`, `notes`, `stack`, `source`, `license`.

   The two "when" fields are what make an example useful later. Write them as concrete situations, not adjectives.
2. Put the code in a single `example.html` if possible: self-contained, so it renders on its own.
3. Write the files and ingest:
   ```
   ingest example --code example.html --meta meta.json [--screenshot shot.png] --scope global --json
   ```
   You can also pass a folder holding those files.
4. If there is no screenshot, make one first:
   ```
   shot example.html --viewports 1280x800 --full false --out <dir> --name screenshot
   ```

**Picture of a UI** (a screenshot, a saved shot from a gallery, an export from a design tool): the user likes how something looks and has no code for it.

The search model reads text only, so a picture is found through the note you write about it. The note is the entry; the image is what the designer opens afterwards. A vague note ("clean modern hero") makes the picture unfindable and useless, so this is where the effort goes.

One image:
1. Read the image file and look at it properly before writing anything.
2. Write the note to a temporary Markdown file, in English, with these sections:
   - `## What it is`: the kind of element or screen and what it is for (pricing section, settings page, data table, onboarding step).
   - `## Layout`: structure, alignment, proportions, spacing rhythm, density.
   - `## Typography`: the families if recognisable, otherwise their character; scale, weight contrast, case.
   - `## Colour`: palette roles, contrast, where the accent is spent. Give approximate hex values when they are clear.
   - `## What makes it work`: the two or three decisions that give it its quality. Be specific enough that someone could apply the idea without seeing the picture.
   - `## When to use` and `## When not to use`: concrete situations.

   Describe the design; do not transcribe its copy, and do not name a brand as the thing to imitate. What goes into the library is the idea, in your words.
3. Ingest it with the note in one step:
   ```
   ingest image <file> --title "…" --element "pricing section" --topics a,b --notes <note.md> --scope global --json
   ```
   `--element` is the kind of thing shown, in the same words a designer would search for. Topics carry style, tone and industry (`dark`, `editorial`, `fintech`, `dense`).

A folder of images:
1. Run `ingest image <folder> --scope global --json`. Every image gets a reference folder with a stub note. Subfolder names are kept as `folder` in each note (for example `sections/hero`) and are a strong hint for the element and topics. Images already in the library are skipped, so the user can run this again whenever the folder grows.
2. For each item in `added`: read its `image`, then replace the stub in its `note` file (everything from `## What it is` down, including the comment) with the full note described above. Also fill in `title`, `element` and `topics` in the front matter; file names are rarely good titles.
3. When all notes are written, run `index build --scope <scope> --json` once.
4. With more than about ten images, say how many there are before starting and offer to do a first batch, since each one takes a careful look.

Tell the user if an image is too small or too cropped to say anything useful about, rather than writing a thin note.

**Live-site reference**: a site whose look the user admires.
1. Explain first: this opens the site in a headless browser, scrolls through it taking screenshots at desktop and mobile size, and measures fonts, sizes, colours, spacing, radii and shadows. It stores no site text or code.
2. Run:
   ```
   ingest site <url> --scope global --title "…" --json
   ```
   Give a real title (the brand or what the site is); page titles are often "Home". Use `--scope project` when the site only matters for this project, such as a competitor.
3. Look at the frames in order: `desktop-01.png` to `desktop-NN.png` and `mobile-01.png` to `mobile-NN.png` are what a visitor sees at each stop while scrolling. They are the main record. `desktop.png` is the whole page in one image and can miss content that only appears on scroll. Then read `facts.json`.
   - The capture waits for loaders to finish and tries to open an entry cover ("click to enter"). The result's `cover` field says what happened. If it is `locked`, the frames only show the cover: look at `desktop-01.png`, work out what a visitor must press, and run again with `--click "<css selector or text=Label>" --force`.
   - A cookie banner is closed with its own button (decline when there is one, otherwise accept); the result's `consent` field gives the label pressed. If a banner is still in the frames, say so.
   - If the frames are blank, identical, or show a cookie wall or bot check, say so and do not write observations from them.
4. Write the **Observations** section of the generated `reference.md` in your own words: what makes it work (hierarchy, rhythm, type pairing, colour use, signature details, what changes between sections and between desktop and mobile), what to borrow as a principle, when the approach fits and when it does not, and what not to copy. Never paste the site's copy or code into the library. Replace the placeholder line under "Observations" with this text.
5. Rebuild the index for that scope afterwards: `index build --scope <scope> --json`.

## After ingesting

- Run a search that should find the new entry, in the user's language, and confirm it shows up near the top:
  ```
  search "<what it is about>" --scope <scope> --json
  ```
- Tell the user what was added, where, and how it will be used.
- Only ingest material the user has the right to use. For third-party sites and pictures of other people's work, the library holds measurements and your own observations for private reference; the generated designs borrow principles, never the layout or copy wholesale.
