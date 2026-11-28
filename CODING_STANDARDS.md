# Coding standards

Judgement calls for the review. `npm run check` (lint, typecheck, tests) covers the mechanical rules, so they are not repeated here.

## Render worker (`lib/render-worker.ts`)

- The worker runs one job at a time, through its `queue`. Every job goes through that queue.
- Shared worker state (the decoded-bitmap cache, the font set) can change only between jobs. Code after an `await` must not assume another job left that state alone, unless the queue guarantees it.
- Full-size renders happen one Photo at a time (ADR 0001). A change that keeps more than one full-size bitmap or canvas alive needs a reason in a comment.

## Frame Plan (`lib/frame-plan.ts`)

- Every Frame and Caption rule lives in the Frame Plan, as a pure function with a test. The worker and the page only pass inputs and draw what the plan says.

## Known limits

- A shortcut with a known limit gets a one-line comment: `// shortcut: <the limit>, <when to upgrade>`.

## Domain language

- UI strings, test names, comments and identifiers use the terms in `GLOSSARY.md` and none of its _Avoid_ words.
- A new domain concept gets its `GLOSSARY.md` entry in the same change.
