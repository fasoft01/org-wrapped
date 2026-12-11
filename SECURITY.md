# Security

## Reporting a vulnerability

Please don't open a public issue. Use GitHub's **Report a vulnerability** button on the Security tab of this repository. You'll get a reply within a few days.

## What the app has access to

| Sign-in      | Scopes                    | Why                                                                                                                                                                           |
| ------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personal     | `read:user`               | Your profile and contribution totals.                                                                                                                                         |
| Organization | `read:user read:org repo` | `read:org` lists organizations and members. `repo` is the only scope GitHub offers for reading private repository history; it also allows writes, which this app never makes. |

The token is used only for `POST https://api.github.com/graphql` with read queries, all of which are in `src/lib/github/queries.ts`.

## How data is handled

- The token lives in an encrypted JWE cookie (`dir` + `A256GCM`, key derived from `SESSION_SECRET`), `httpOnly`, `Secure` in production, `SameSite=Lax`, 8-hour lifetime.
- The OAuth flow uses a single-use `state` cookie against CSRF; sign-out is POST-only.
- GitHub responses are cached in process memory for at most 15 minutes, keyed by the viewer's login, so one viewer's cache can never answer another viewer's request.
- Nothing is written to disk or sent anywhere except GitHub.
- Responses carry a strict Content-Security-Policy, `X-Frame-Options: DENY`, HSTS and `nosniff`.

## Running your own

Self-hosting is the recommended way to use Org Wrapped with private repositories: then the only parties involved are your server and GitHub. Rotate `SESSION_SECRET` to sign everyone out.
