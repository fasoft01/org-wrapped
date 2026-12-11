import { AUTHOR, REPO_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-[var(--muted)] sm:px-6">
        <span>
          <a href={REPO_URL} className="hover:text-[var(--fg)]">
            Org Wrapped
          </a>{" "}
          · open source, MIT · built by <b className="text-[var(--fg)]">{AUTHOR.handle}</b> ({AUTHOR.name})
        </span>
        <span>Self-hosted: your data stays between this deployment and GitHub.</span>
      </div>
    </footer>
  );
}
