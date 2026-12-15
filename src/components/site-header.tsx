import type { Session } from "@/lib/auth/session";
import { Avatar } from "./ui";
import { Wordmark } from "./brand";

export function SiteHeader({ session, viewer }: { session: Session | null; viewer?: { login: string; avatarUrl: string } }) {
  const login = viewer?.login ?? session?.login;
  const avatar = viewer?.avatarUrl ?? session?.avatarUrl;
  return (
    <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
      <Wordmark />
      {session && (
        <div className="flex items-center gap-3">
          {session.isDevToken && (
            <span className="hidden rounded-full bg-sun px-3 py-1 text-xs font-semibold text-ink sm:inline">Development token</span>
          )}
          {login && <span className="hidden text-sm text-[var(--muted)] sm:inline">@{login}</span>}
          {avatar && <Avatar src={avatar} alt="" size={36} />}
          {!session.isDevToken &&
            (session.provider === "gitlab" ? (
              // GitLab has no account picker to send people to: the way across is GitHub.
              <a
                href="/api/auth/login?provider=github&switch=1"
                className="hidden text-sm font-medium text-[var(--muted)] underline-offset-4 hover:text-[var(--fg)] hover:underline md:inline"
                title="Sign in with a GitHub account instead"
              >
                Use GitHub instead
              </a>
            ) : (
              <a
                href={`/api/auth/login?provider=github&switch=1${session.access === "personal" ? "&mode=personal" : ""}`}
                className="hidden text-sm font-medium text-[var(--muted)] underline-offset-4 hover:text-[var(--fg)] hover:underline md:inline"
                title="Sign in with another GitHub account, such as your work one"
              >
                Switch account
              </a>
            ))}
          {!session.isDevToken && (
            <form action="/api/auth/logout" method="post">
              <button className="h-10 rounded-full border border-[var(--line)] px-4 text-sm font-medium hover:border-[var(--fg)]">
                Sign out
              </button>
            </form>
          )}
        </div>
      )}
    </header>
  );
}
