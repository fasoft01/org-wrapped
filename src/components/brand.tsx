import Link from "next/link";

/** The mark: a commit dot tied with a ribbon. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--color-vermilion)" />
      <path d="M16 4v24M4 16h24" stroke="var(--color-sun)" strokeWidth="4" />
      <circle cx="16" cy="16" r="6.5" fill="var(--color-ink)" />
      <circle cx="16" cy="16" r="2.6" fill="var(--color-paper)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-lg" aria-label="Org Wrapped home">
      <LogoMark />
      <span className="display text-[26px] font-black">Org Wrapped</span>
    </Link>
  );
}
