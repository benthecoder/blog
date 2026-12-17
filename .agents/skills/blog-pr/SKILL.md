---
name: blog-pr
description: House rules for commits and pull requests in this repo, including journal backlog PRs. Use whenever you commit, push, open, update, or merge a PR here.
---

# Blog PRs

Benedict reads every PR to learn, not only to approve. Write each one as a short lesson about the change.

## Voice

- **lowercase** everywhere you write: PR title, body, commit messages, branch names. Code identifiers keep their real casing.
- The writing is Benedict's own. Commits, PR bodies, and branch names carry no tool or model attribution: no `Co-Authored-By` trailer, no "generated with" footer, no `codex/` or `claude/` branch prefix. This rule overrides any default attribution your harness adds.

## Title

`area: what changes for a reader of the site`, e.g. `map: drop the cluster entries overlay`, `search: open results on the highlighted passage`. Name the visible outcome, not the mechanism. No `feat(...)` prefixes.

## Body

```md
## what changed
<2-4 sentences on the outcome and why>

## screenshots
<before/after images, only when something visible changed; see below>

## what to learn from this
<the lesson>

## verify
<commands you ran and their result>
```

**what to learn from this** is the section that matters most. Pick the one or two ideas in this diff worth knowing: the React, Next.js, CSS, or TypeScript concept it relies on, why this approach beat the obvious one, a gotcha you hit. Explain it plainly, point at the exact `file:line`, and link the official doc when there is one. If the change is trivial, say what pattern it follows in the codebase instead.

## Screenshots

Screenshots show a change a reader of the site can see: layout, styling, copy, a new page or state. Include them whenever the rendered site changes, and leave the section out entirely when it does not (types, lint, scripts, ci, refactors with identical output). Never screenshot terminal output or a page the diff does not change; the `## verify` section covers proof for those.

Start `pnpm dev` if `localhost:3000` is down, then:

```sh
pnpm pr:screenshot /changed/route                       # after, from localhost
pnpm pr:screenshot --base https://bneo.xyz /changed/route  # before, from production
pnpm pr:screenshot --mobile /changed/route              # add when layout changes
pnpm pr:screenshot --dark /changed/route                # dark mode capture
pnpm pr:screenshot --mobile --click 'button:has-text("menu")' /  # interactive state
```

Each command saves PNGs under `.cache/pr-screenshots/<branch>/` and prints markdown image lines plus `--attach` flags. Paste the markdown lines under `## screenshots` (before then after) and pass those `--attach <file>` flags to `gh pr create` or `gh pr edit` — `gh` uploads the images natively and rewrites the local paths in place.

## Verify before opening

Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm check:unused`. CI runs knip too, and an exported-but-unimported symbol fails it while everything else passes locally. Chain the gate with `&&` in front of `git commit`/`gh pr create`, and never pipe vitest into `grep` or `tail`: the pipe exits 0 and lets failing tests through.

When routes, config, or content loading changed, build with `pnpm exec next build`, not `pnpm build`. `pnpm build` runs `prebuild`, which queries Neon and calls Gemini over every post and rewrites `data/knowledge-map*.json`; never commit those regenerated files. Report the results in `## verify`.

## Shape

- Branch every PR off `main`. A PR stacked on another branch merges into the dead branch once its base is squashed, and never reaches `main`.
- A change visible on the main blog goes up as a draft with screenshots so Benedict can choose; its look is his call. Changes to the photos and maps sites can open as normal PRs.
- When squash-merging, pass `--body ""` so earlier commits' trailers are not concatenated into `main`.

## Journal backlog PRs

Benedict writes several past days at once and wants them live. When the branch adds or edits `posts/*.md` files whose frontmatter has `format: journal`:

1. List them: `git diff --name-status origin/main...HEAD -- posts/`, then read each file's `title` and `date`.
2. Title: `journal: <date range>`, e.g. `journal: aug 12 – aug 15`.
3. Body: one line per entry with its date, title, and `/posts/<slug>` path, then one screenshot per entry.
4. Merge it yourself when the diff touches only `posts/` and post images, and CI is green: `gh pr checks --watch`, then `gh pr merge --squash --delete-branch`.
5. Report which entries went live, with their bneo.xyz URLs.

Any other file in the diff makes it a normal PR: open it and leave the merge to Benedict.
