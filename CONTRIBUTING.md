# Contributing

Thanks for helping. New cards, nicknames, soundtracks and fixes are all welcome.

## Setup

```bash
npm install
cp .env.example .env.local   # a GITHUB_TOKEN is enough for local work
npm run dev
```

Open `/demo` to work on the story without hitting GitHub at all.

## Before you open a PR

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

CI runs the same steps.

## Where things live

- **A new stat:** compute it in `src/lib/wrap/compute.ts`, add it to `Wrap` in `types.ts`, and add a test in `wrap.test.ts`.
- **A new card:** add it in `buildCards()` in `src/components/wrap/cards.tsx`. Cards size everything in `cqw` units so they scale with the card.
- **A new nickname:** add a rule to `RULES` in `src/lib/wrap/nicknames.ts`, with an evidence threshold so it isn't handed out on thin data.
- **A new soundtrack:** add a `Track` in `src/lib/music/tracks.ts`. Patterns are one bar of sixteenths; the test checks they're well-formed.
- **A new GitHub query:** put the document in `queries.ts` and the paging in `fetchers.ts`. Respect the page caps.

## Guidelines

- Keep the wrap engine pure: no I/O in `src/lib/wrap`.
- Every number on screen must be explainable from GitHub data.
- No analytics, trackers or third-party scripts, ever.
- Accessibility: keyboard reachable, `prefers-reduced-motion` respected, text contrast AA.
