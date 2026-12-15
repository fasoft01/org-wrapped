# Security

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's **Report a vulnerability** button on the Security tab of this repository. You'll get a reply within a few days.

## What the app has access to

### With a GitHub App (recommended; `GITHUB_APP_SLUG` set)

Read-only permissions that GitHub itself enforces: the app cannot push, delete, comment or change settings anywhere.

| Permission                       | Why                                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Repository → Contents: read      | Commit history (dates, counts, branches). GitHub bundles file access here; the app never reads files. |
| Repository → Metadata: read      | Repository names and languages (granted to every GitHub App).                                         |
| Repository → Pull requests: read | Pull requests and reviews.                                                                            |
| Organization → Members: read     | Who is in the organization, for team leaderboards.                                                    |

Each organization installs the app and chooses which repositories it may read; an owner can narrow or remove that at any time. A person's token only reaches what both they and the installation can.

### With an OAuth app

| Sign-in      | Scopes                    | Why                                                                                                                                                                           |
| ------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personal     | `read:user`               | Your profile and contribution totals.                                                                                                                                         |
| Organization | `read:user read:org repo` | `read:org` lists organizations and members. `repo` is the only scope GitHub offers for reading private repository history; it also allows writes, which this app never makes. |

The token is used only for read requests: `POST https://api.github.com/graphql` with the queries in `src/lib/github/queries.ts`, and three REST reads in `src/lib/github/fetchers.ts` (a user's public organizations, the app's installations visible to the user, and the API root to check the lookup token).

### With GitLab (`GITLAB_CLIENT_ID` set)

| Scopes               | Why                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `read_user read_api` | Your profile, groups and members, your events, commits and merge requests. Both scopes are read-only: no writes possible. |

The token is used only for reads against your GitLab (`/api/v4` and `/api/graphql`), in `src/lib/gitlab/`. GitLab tokens expire after two hours anyway; sessions end then too, and the token is revoked at `/oauth/revoke` on sign-out or when the session ends.

GitLab avatars are fetched through `/api/avatar`, so the browser still only talks to this site and GitHub. That route fetches only from the configured `GITLAB_URL` and Gravatar, follows redirects only within those, and serves only PNG, JPEG, GIF, WebP or AVIF up to 1 MB (never SVG).

GitLab username lookups (`GITLAB_PUBLIC_TOKEN`) use a token that must only reach public data. GitLab has no such token type, so before using it the app asks GitLab about it and refuses it unless it has only the `read_api` (and optionally `read_user`) scope, belongs to an account that is not an administrator or a bot, and that account is a member of no group and no project. Lookups share the GitHub lookups' rate limits and are cached for an hour.

A GitLab sign-in is never taken for a GitHub account with the same username: cache entries, team passes and their cookies are kept per provider, and showdowns accept GitHub sign-ins only.

## How data is handled

- The token lives in an encrypted JWE cookie (`dir` + `A256GCM`, key derived from `SESSION_SECRET`), `httpOnly`, `Secure` in production, `SameSite=Lax`, 8-hour lifetime.
- The OAuth flow uses a single-use `state` cookie against CSRF; sign-out is POST-only.
- GitHub responses are cached in process memory for at most 15 minutes, keyed by the viewer's login, so one viewer's cache can never answer another viewer's request.
- Nothing is written to disk or sent anywhere except GitHub.
- Responses carry a strict Content-Security-Policy, `X-Frame-Options: DENY`, HSTS and `nosniff`.

## Running your own

Self-hosting is the recommended way to use Org Wrapped with private repositories: then the only parties involved are your server and GitHub. Rotate `SESSION_SECRET` to sign everyone out.
