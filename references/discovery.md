# Discovery: interviewing the user

Discovery turns a vague wish ("a site for my pottery studio") into a brief that a designer could work from without asking again. Every later decision (direction, tokens, copy, layout) is judged against that brief. Skipping or rushing discovery is the most common reason generated design looks generic. Without specifics, the safe average fills the gap.

This file covers how to run the interview and what the brief must contain. The command skills decide which themes apply to them.

## How to ask

- **Use the AskUserQuestion tool, 3–4 questions per round.** One round is one theme or two related themes. Do not dump twenty questions at once, and do not ask one question per turn either. Both wear people out.
- **Speak the user's language.** Detect it from their messages and write every question, option and summary in it. Keep the brief file itself in the user's language too, because they will read it. Technical names (token, hero, WCAG) can stay as they are.
- **Explain jargon in a few words in parentheses** the first time it appears: "hero (the first screen visitors see)", "density (how much fits on one screen)", "dark mode (a dark colour theme the visitor can switch to)". Assume a smart non-designer.
- **Offer concrete options, not open fields,** where you can: 3–4 options that are genuinely different, each with a short description. The tool always lets the user type their own answer, so do not add an "Other" option. Put your recommendation first and say why in its description when you have a reason.
- **Adapt.** Each round is chosen from what you already know. If the user's first message already answers a question, do not ask it; confirm it in your summary instead. If an answer opens something important ("it's for a clinic", which brings privacy, trust and accessibility to the front), follow it.
- **Let the user stop.** Mention once, early, that they can say "enough" at any point, and that you will make sensible assumptions and list them. When they stop, fill the gaps with assumptions, mark them as assumptions in the brief, and move on.
- **Summarise between rounds** in two or three lines ("So far: a booking site for a three-person yoga studio in İzmir, calm and warm rather than sporty, Turkish first with English later."). This lets the user correct you early.

## Themes

Pick the themes that matter for the command. A small component needs one round. A full website usually needs three or four. Order matters: the first rounds are about the business and the people, the visual questions come later. Visual preferences only make sense once you know who the design is for.

1. **What and why.** What is being made, for whom, what it must achieve (bookings, sign-ups, trust, information), and what success looks like. For apps: the core task people come to do, and how often.
2. **Audience.** Who uses it, what they already know, what device they are likely on, what they worry about. Accessibility needs beyond the AA baseline (older audience, low vision, low bandwidth).
3. **Brand and tone.** Existing name, logo, colours or fonts that must be kept. Three adjectives for how it should feel, and one it must never feel like. Competitors or neighbours it must stand apart from.
4. **Visual taste.** References the user likes, as URLs or descriptions, and what exactly they like about each. Things they dislike. How dense it should feel, how much colour, photography or illustration. Offer contrasting options ("quiet and editorial" vs "bold and graphic" vs "soft and friendly").
5. **Content.** Content language(s) and whether i18n (more than one language) is needed now or later. Whether real copy exists. If not, the brief must hold enough facts to write real copy: names, offers, prices, places, proof points. Never plan around lorem ipsum.
6. **Constraints.** Dark mode (yes, no, later). Must-have pages or features. Deadlines or launch context. Hosting or framework constraints are rare, since output is always a front-end project.

For web apps, add: main objects and actions (what users create, edit and find), roles, and the screens people spend most time on. For websites, add: the pages, and for each page the one thing a visitor should do.

## Using the library during discovery

When the user names a style or industry, a quick `search` can surface relevant principles or examples to inform your options, for example `search "calm healthcare booking" --type sections`. Do not show search results to the user as such. Use them to make your options sharper.

If the user shares a site they admire, offer to ingest it as a reference (`ingest site <url> --scope project`). That measures its type, colour and spacing, so "like that one" becomes concrete. Ask first: it opens a browser and stores screenshots in the project.

## The brief

Write `.mudesign/brief.md` (see `${CLAUDE_PLUGIN_ROOT}/references/state.md`) when discovery ends. Show it to the user and ask for corrections before moving on. Structure:

```markdown
# Brief: <project name>

## Summary
Two or three sentences a stranger could understand.

## Goal and success
## Audience
## Brand and tone
- Feels: … / Never feels: …
- Keep: (existing assets)
## Visual direction notes
- Likes: … (and why)  / Dislikes: …
- Density: … / Colour: … / Imagery: …
## Content
- Language(s): … / i18n: now | later | no
- Facts for copy: names, offers, numbers, places, proof
## Scope
- Pages / screens / components and the one job of each
## Constraints
- Dark mode: yes | no | later
- Accessibility beyond WCAG AA: …
## Assumptions
- Things the user did not answer, and what was assumed.
```

A good brief is specific enough that two different designers would build recognisably the same thing from it. If yours could describe any business in the category, ask one more round.
