# Consulting the library

The library holds what the user chose to teach mudesign: pictures and sites they like, books on interface and experience design, principles and worked examples. A page built without looking at it is built from habit, and the user's own references sit unused. So looking is a required step of planning, not an option.

## When it is required

Before the plan of each of these is shown to the user:

- an app shell or a site's page plan,
- a page or screen,
- a section,
- a component that shows data or takes input (table, form, filter bar, inbox, card with states, chart, dialog flow).

It is not required for a small fix, a restyle of an approved piece, or a trivial component (a badge, a divider). Colour and type sources are read when the design system is made; you do not need to return to them for every piece. What each piece needs is how the thing should work and be laid out: interface and experience guidance, component patterns, and references that show the same kind of screen.

## How

Run `consult` from the project folder, once for what the piece is and once for the job the user does there:

```
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "orders list: data table with filters and bulk actions" --json
node "${CLAUDE_PLUGIN_ROOT}/engine/bin/mudesign.mjs" consult "finding one record in a long list and acting on it without leaving the page" --json
```

- Write the command out in full each time. Do not put `node …` in a shell variable and call the variable: zsh treats the whole string as one program name and the call fails with "no such file or directory".
- Do not cut the output with `head`. It is already short.
- Queries are plain descriptions, in English or the user's language. Name the element in the words a designer would use (`data table`, `empty state`, `pricing section`), and in the second query describe the task, not the look.
- Do not add `--type`. `consult` already answers separately for each kind of material, so books cannot push references out of the results:
  - `references`: pictures and captured sites the user saved. Each has a `note` and `pictures`.
  - `guidance`: passages from books and principle notes. The `passage` is the text itself.
  - `examples`: worked code examples, each with a `note` (`meta.json`) and a screenshot.

`search` is still there for a narrow look-up (`search "<query>" --type components`), but it does not replace this step: a type filter hides everything of another type, references and books included.

## What to do with the results

1. **Read every guidance passage.** They are short. If one is on the subject and you need more than the passage, open the `file` and read around it.
2. **For each reference or example that fits the piece, Read its note, then open its picture with the Read tool.** The note says why it was kept and when not to use it; the picture shows what the note cannot. A result fits when it shows the same kind of element or solves the same task, whatever its industry or colours. Results that do not fit are skipped; say so rather than forcing them.
3. **Take ideas, not copies.** Structure, hierarchy, how states and filters are handled, how density is managed. Never the copy, brand, palette or exact layout of someone else's work. The project's own tokens and direction always win over a reference's look.

## What to record

The plan you show the user and the piece's entry in `state.json` both say what the library gave you:

```json
"library": [
  { "id": "references/videoframe-6746", "took": "filters as sentence chips with a result count; status as dot + word" },
  { "id": "sources/ui-design-systems-mastery", "took": "table density: one row height, compact option later" }
]
```

- One line per source you actually opened and used. In the plan for the user, say it in a sentence ("The filter bar follows the reports-list reference you saved: …").
- If nothing fitted, record `"library": []` and say what was missing ("nothing on review inboxes; closest was a reports table"). That tells the user what to add with `/mudesign:ingest`.
- Do not list a source you did not open.

## The researcher agent

For a broad question (a whole brief, a direction, an unfamiliar domain) ask the `mudesign:library-researcher` agent for a digest instead; it runs several queries and keeps the raw results out of your context. For a single page, section or component, run `consult` yourself: you need to see the pictures, and a digest cannot show them to you.
