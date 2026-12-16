<div align="center">

# Org Wrapped

**Your team's year in code, wrapped.**

A self-hosted, open-source year-in-review for GitHub. Each person gets a story with its own soundtrack: commits, pull requests, reviews, their power hour, the late nights and the nickname they earned. Organizations also get a team dashboard.

[Play the demo](#demo) · [Self-host it](#self-hosting) · [Privacy](#privacy-and-security) · [Contribute](CONTRIBUTING.md)

Created by **Fasoft (Farai Matsika)**

</div>

---

## What you get

|                               |                                                                                                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Personal wraps**            | Anyone signs in with `read:user` only (no access to code) and gets their own story.                                                                                                                     |
| **Team dashboard**            | Org owners get a sortable leaderboard (commits, merged PRs, reviews for others, active days, streaks), monthly activity and team awards.                                                                |
| **Reviews count**             | Approvals, change requests and comments on other people's PRs, so the reviewers who unblock everyone get credit.                                                                                        |
| **After hours, honestly**     | Commit times are read in each author's own UTC offset, then compared with your working hours.                                                                                                           |
| **Projects & production**     | Every project someone worked on, with its dev and production branches detected, and how many of their commits are live in production.                                                                   |
| **Unmerged work, flagged**    | Branches with commits that never reached the main line, stale and abandoned pull requests, in the wrap and on the dashboard.                                                                            |
| **Private work still counts** | Contributions in private repos the sign-in can't read are counted from GitHub's calendar, so the wrap leads with the full total, not just visible commits.                                              |
| **Stars and badges**          | Stars on your repositories, your most-starred projects, followers, sponsors and GitHub programs such as GitHub Stars, celebrated on their own card.                                                     |
| **Nicknames**                 | 20 evidence-based nicknames developers will actually put in their bio: Friday Deployer, LGTM Dispenser, Negative Lines Club, Straight to Prod…                                                          |
| **An original soundtrack**    | Five moods composed live with the Web Audio API. No samples, nothing to license.                                                                                                                        |
| **Share cards**               | A 1080×1350 PNG for each wrap, plus a copy-as-text summary.                                                                                                                                             |
| **Live globe**                | `/live` and the landing page show where people are unwrapping right now on a dotted globe you can spin and zoom: live, 24 hours, 7 or 30 days, by country, source and device. Anonymous and city-level. |

## Demo

`/demo` plays a wrap built from made-up data. It needs no sign-in, so you can try it before deploying.

## Self-hosting

You need Node 20.9+ (or Docker) and a GitHub App (recommended) or an OAuth app.

### 1a. Create a GitHub App (recommended: read-only, enforced by GitHub)

Go to **GitHub → Settings → Developer settings → GitHub Apps → New GitHub App** (or your organization's settings, so the app belongs to the org).

- **Homepage URL:** your deployment URL, e.g. `https://wrapped.example.com`
- **Callback URL:** `https://wrapped.example.com/api/auth/callback`; tick **Request user authorization (OAuth) during installation**
- **Expire user authorization tokens:** on (tokens last 8 hours; the site's session is 2)
- **Webhook:** untick **Active** (the app needs no events)
- **Permissions**, all **Read-only**:
  - Repository → **Contents** (commit history: dates and counts; the app never reads files), **Metadata** (automatic), **Pull requests**
  - Organization → **Members** (team leaderboards)
- **Where can this GitHub App be installed?** Any account, or only yours for a private deployment

Copy the client ID, generate a client secret, and note the app's URL name (`github.com/apps/<slug>`) for `GITHUB_APP_SLUG`. Organizations then **install** the app and choose which repositories it may read; members sign in once.

### 1b. Or create a GitHub OAuth app

Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App** (or use your organization's settings so the app belongs to the org).

- **Homepage URL:** your deployment URL, e.g. `https://wrapped.example.com`
- **Authorization callback URL:** `https://wrapped.example.com/api/auth/callback`

Copy the client ID and generate a client secret. OAuth apps can't read private history without the `repo` scope, which also allows writes; prefer the GitHub App.

> If your organization restricts third-party apps, an owner approves the app once under **Organization settings → Third-party access**.

### 1c. Optional: also sign in with GitLab

On gitlab.com (or your own GitLab), go to **User settings → Applications** (or a group's **Settings → Applications**) and add an application:

- **Redirect URI:** `https://wrapped.example.com/api/auth/callback` (the same callback as GitHub)
- **Confidential:** yes
- **Scopes:** `read_user` and `read_api` (both read-only)

Set `GITLAB_CLIENT_ID` and `GITLAB_CLIENT_SECRET`, and `GITLAB_URL` for a self-hosted GitLab. The sign-in pages then offer **Continue with GitLab** beside GitHub. GitLab sign-ins get their own wrap and their groups' dashboards and leaderboards (subgroups included; group owners are the "admins"). Username lookups work for GitLab too once `GITLAB_PUBLIC_TOKEN` is set (below). Like GitHub lookups, they count private work without details when the person allows it: on GitLab, by ticking **Include private contributions on my profile** in their profile settings (this covers the last 12 months). Projects, showdowns and head-to-heads stay GitHub-only for now.

### 2. Configure

```bash
cp .env.example .env.local
openssl rand -base64 32   # paste as SESSION_SECRET
```

| Variable                                               | Required           | What it does                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`            | yes                | From the OAuth app.                                                                                                                                                                                                                                                                                                               |
| `SESSION_SECRET`                                       | yes                | 32+ characters; encrypts the session cookie.                                                                                                                                                                                                                                                                                      |
| `APP_URL`                                              | yes in production  | Public URL, must match the OAuth app.                                                                                                                                                                                                                                                                                             |
| `ALLOWED_ORGS`                                         | no                 | Comma-separated orgs this deployment serves. Personal wraps always work.                                                                                                                                                                                                                                                          |
| `DASHBOARD_ACCESS`                                     | no                 | `admins` (default): only org owners see the dashboard and teammates' wraps. `members`: every member does.                                                                                                                                                                                                                         |
| `WORK_START_HOUR`, `WORK_END_HOUR`, `WORK_DAYS`        | no                 | Working hours for "after hours". Default 8–18, Monday to Friday.                                                                                                                                                                                                                                                                  |
| `PRODUCTION_BRANCHES`, `DEV_BRANCHES`                  | no                 | Branch names meaning production and development, in priority order. Defaults: `production,prod,main,master` and `dev,develop,development,staging`.                                                                                                                                                                                |
| `NEXT_PUBLIC_REPO_URL`                                 | no                 | Repo link on the landing page. Set at build time.                                                                                                                                                                                                                                                                                 |
| `GITLAB_CLIENT_ID` / `GITLAB_CLIENT_SECRET`            | for GitLab         | From the GitLab application (1c). Set both to add GitLab sign-in; leave both empty to stay GitHub-only.                                                                                                                                                                                                                           |
| `GITLAB_URL`                                           | no                 | Your GitLab's address for a self-hosted instance, e.g. `https://gitlab.example.com`. Defaults to `https://gitlab.com`. Read at runtime.                                                                                                                                                                                           |
| `GITLAB_PUBLIC_TOKEN`                                  | no                 | Turns on GitLab username lookups (`/u/<username>?provider=gitlab`, no sign-in). A personal access token with only the **read_api** scope, from an account that is not an admin and belongs to **no group and no project**, so it can only read public data. The app checks all of this at first use and refuses anything else.    |
| `GITHUB_APP_SLUG`                                      | with a GitHub App  | The app's URL name (`github.com/apps/<slug>`). Switches sign-in to the GitHub App: no scopes, read-only permissions, and organizations listed from where the app is installed.                                                                                                                                                    |
| `GITHUB_PUBLIC_TOKEN`                                  | no                 | Turns on username lookups (`/u/<username>`, no sign-in). Must be a classic token with **no scopes**, so it only reads public data; the app checks this and refuses anything else. Lookups are rate limited and cached for an hour.                                                                                                |
| `FEATURED_PROFILES`                                    | no                 | Comma-separated usernames for the landing page's avatar wall and featured cards (public data only; needs `GITHUB_PUBLIC_TOKEN`). Featured lookups don't count against a visitor's limit.                                                                                                                                          |
| `GITHUB_TOKEN`                                         | dev only           | A personal access token to skip OAuth locally. Ignored in production.                                                                                                                                                                                                                                                             |
| `POSTHOG_KEY`, `POSTHOG_API_KEY`, `POSTHOG_PROJECT_ID` | for the live globe | A PostHog project key (`phc_…`) to record wraps, a personal API key (`phx_…`) with only the **query:read** scope to read them back, and the project's number. Without them the globe shows clearly labelled sample data. `POSTHOG_HOST` defaults to `https://us.i.posthog.com` (EU: `https://eu.i.posthog.com`). Read at runtime. |
| `AUTHOR_WHATSAPP`                                      | no                 | The maker's WhatsApp, digits with the country code. "Coffee & a review" opens a chat through `/coffee`, so the number never appears in a page. Empty: the button goes to the maker's GitHub. Read at runtime.                                                                                                                     |

### 3. Run

```bash
git clone https://github.com/fasoft01/org-wrapped.git
cd org-wrapped
npm install
npm run dev        # http://localhost:3000
```

**Docker**

```bash
docker build -t org-wrapped .
docker run -p 3000:3000 --env-file .env.local org-wrapped
```

**Vercel:** [deploy your own copy](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffasoft01%2Forg-wrapped), add the environment variables, deploy.

## Privacy and security

- **No database.** Results are cached in memory for 15 minutes per viewer, then dropped.
- **Encrypted session.** The GitHub token is kept in an encrypted (A256GCM), `httpOnly`, `SameSite=Lax` cookie. A session lasts 2 hours, then its GitHub token is revoked: at sign-out, on the next visit after it ends, or by a timer while the server is up.
- **Read-only.** The token is only used for GraphQL reads.
- **No ad trackers.** No cookies beyond sign-in, no third-party scripts and a strict Content-Security-Policy. Deployments on Vercel load Vercel's cookie-free [Web Analytics](https://vercel.com/docs/analytics) from their own domain to count anonymous page views, with no personal data. Self-hosted copies don't load it.
- **Live globe, anonymous.** When PostHog is set up, starting a wrap sends one event through this server (the browser never loads PostHog): the kind of wrap, device type, referring site and the IP address, which PostHog turns into a city. No GitHub name, organization or repository is sent. The visitor id is a salted hash of IP and browser that changes every day, and no cookie is set.
- **Scopes.** Personal sign-in asks for `read:user`. Organization sign-in adds `read:org` and `repo`. GitHub has no read-only scope for private repositories, which is why self-hosting and open source matter here. See [SECURITY.md](SECURITY.md).

### Who can see what

|                          | Own wrap        | Teammates' wraps              | Team and project leaderboards                              |
| ------------------------ | --------------- | ----------------------------- | ---------------------------------------------------------- |
| Username lookup          | ✓ (public data) | –                             | –                                                          |
| Personal sign-in         | ✓ (public data) | –                             | –                                                          |
| Org member               | ✓               | if `DASHBOARD_ACCESS=members` | ✓ own row named, others anonymous (all named if `members`) |
| Member with a share link | ✓               | ✓ until the link expires      | ✓ with names                                               |
| Org owner                | ✓               | ✓                             | ✓ with names                                               |

**Share links.** With `DASHBOARD_ACCESS=admins`, an owner can give one member the full team view from the bottom of the dashboard: pick a member and 7, 30 or 90 days, then copy or email the link. The link is encrypted with `SESSION_SECRET`, names its recipient and works only for them once they sign in, so forwarding it gives nobody else anything. Nothing is stored, so a link can't be withdrawn early; changing `SESSION_SECRET` cancels every link (and signs everyone out).

Anonymous rows are masked on the server: other people's names, logins, avatars and emails never reach a member's browser, only their numbers. Ranking against the team is meant to motivate, not to expose.

The app only shows what the signed-in viewer's own token can see on GitHub, so it can never reveal a private repo to someone without access to it.

## How it works

```
src/
├── app/                 routes: landing, /me, /org/[org], /org/[org]/[login], /demo, /api/*
├── components/
│   ├── landing/         public landing page
│   ├── dashboard/       leaderboard
│   └── wrap/            the story player, cards and visuals
└── lib/
    ├── wrap/            pure engine: RawActivity → Wrap (time, streaks, nicknames). Fully unit-tested.
    ├── github/          GraphQL client, queries, fetchers (paged, capped, batched)
    ├── music/           Web Audio sequencer and the five tracks, written as data
    ├── auth/            OAuth, encrypted sessions
    └── data.ts          access rules + caching, the only place pages get data from
```

The fetchers turn GitHub's API into a plain `RawActivity`; `computeWrap()` turns that into a `Wrap` without any I/O, so every stat is testable with fixtures.

Commit timing reads `authoredDate` from each repository's history, which keeps the author's own timezone offset. For each of a person's 12 busiest repositories the app detects the production and development branches by name, counts the person's commits on each, and reads commit timing from the development branch, where work lands first. Branches whose latest commit is theirs, with no merged pull request and commits the development branch doesn't have, are reported as unmerged work. For very busy years the history is sampled (the 12 busiest repos, up to 500 commits each), and the wrap says so.

GitHub never shows a token the details of private repositories it can't read; it shares only a count. Personal wraps ask for the public profile alone, so for many people most of the year is that count. The wrap leads with total contributions whenever private work outweighs visible commits, builds the calendar, streak and weekly rhythm from GitHub's contribution calendar (which includes private work), and never inflates commits, hours or pull requests it can't see. GitHub's profile achievements (such as Pull Shark) are not available through its API, so the wrap celebrates stars and GitHub's programs instead.

## Development

```bash
npm run dev         # dev server
npm test            # unit tests (vitest)
npm run lint
npm run typecheck
npm run build
```

## Author

Designed and built by **Fasoft (Farai Matsika)**. Issues and pull requests are welcome.

## Licence

[MIT](LICENSE) © 2026 Farai Matsika (Fasoft)
