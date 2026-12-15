import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/* eslint-disable @next/next/no-img-element -- avatars come from GitHub at many sizes; plain img keeps self-hosting config-free */
export function Avatar({ src, alt, size = 40, className = "" }: { src: string; alt: string; size?: number; className?: string }) {
  const url = src.includes("?") ? `${src}&s=${size * 2}` : `${src}?s=${size * 2}`;
  return <img src={url} alt={alt} width={size} height={size} className={`shrink-0 rounded-full bg-[var(--line)] ${className}`} />;
}

export function ButtonLink({ variant = "solid", className = "", ...props }: ComponentProps<typeof Link> & { variant?: "solid" | "ghost" }) {
  const styles =
    variant === "solid" ? "bg-[var(--fg)] text-[var(--bg)] hover:opacity-90" : "border border-[var(--line)] hover:border-[var(--fg)]";
  return (
    <Link
      {...props}
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold transition ${styles} ${className}`}
    />
  );
}

export function GitHubIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8a8 8 0 0 0 5.47 7.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.88.87 2.34.66.07-.52.28-.87.5-1.07-1.78-.2-3.65-.89-3.65-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

/** GitLab's tanuki, in one colour like the GitHub mark. */
export function GitLabIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="m23.6 9.6-.03-.09-3.27-8.53a.85.85 0 0 0-.34-.4.87.87 0 0 0-1 .05.87.87 0 0 0-.29.44l-2.2 6.75H7.53L5.33 1.07a.86.86 0 0 0-.29-.45.87.87 0 0 0-1-.05.86.86 0 0 0-.34.4L.43 9.5l-.03.09a6.07 6.07 0 0 0 2.01 7.01l.01.01.03.02 4.98 3.73 2.47 1.87 1.5 1.13a1 1 0 0 0 1.22 0l1.5-1.13 2.47-1.87 5.01-3.75.01-.01a6.07 6.07 0 0 0 2-7Z" />
    </svg>
  );
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-[var(--line)] bg-[var(--surface)] ${className}`}>{children}</div>;
}

export function Stat({ value, label, accent = false }: { value: ReactNode; label: string; accent?: boolean }) {
  return (
    <div>
      <div className={`display tabular text-[clamp(40px,5vw,60px)] ${accent ? "text-vermilion" : ""}`}>{value}</div>
      <div className="text-sm text-[var(--muted)]">{label}</div>
    </div>
  );
}

export function YearSwitcher({ year, hrefFor, years }: { year: number; hrefFor: (y: number) => string; years: number[] }) {
  return (
    <nav aria-label="Year" className="flex flex-wrap gap-1.5">
      {years.map((y) => (
        <Link
          key={y}
          href={hrefFor(y)}
          aria-current={y === year ? "page" : undefined}
          className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold ${
            y === year ? "bg-[var(--fg)] text-[var(--bg)]" : "border border-[var(--line)] hover:border-[var(--fg)]"
          }`}
        >
          {y}
        </Link>
      ))}
    </nav>
  );
}

/** The current year and the two before it. */
export function recentYears(now = new Date()): number[] {
  const y = now.getUTCFullYear();
  return [y, y - 1, y - 2];
}

export const formatNumber = (n: number) => n.toLocaleString("en");
