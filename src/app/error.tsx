"use client";

import Link from "next/link";
import { LogoMark } from "@/components/brand";

/**
 * Last resort: a real bug. Known problems (expired sign-in, rate limits, access)
 * never get here; they have their own pages. This one offers every way forward.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-16 sm:px-6 sm:py-24">
      <Link href="/" className="mb-6 flex items-center gap-2.5" aria-label="Org Wrapped home">
        <LogoMark />
        <span className="display text-2xl">Org Wrapped</span>
      </Link>
      <div className="h-2 w-16 rounded-full bg-vermilion" />
      <h1 className="display text-[clamp(36px,6vw,52px)]">That didn&apos;t wrap</h1>
      <p className="text-lg text-[var(--muted)]">
        Something went wrong on our side, not yours. Trying again usually works. If you were signed in a while ago, signing in again can
        help too.
      </p>
      <div className="mt-2 flex flex-wrap gap-3">
        <button onClick={reset} className="h-12 rounded-full bg-[var(--fg)] px-6 font-semibold text-[var(--bg)]">
          Try again
        </button>
        <a href="/api/auth/login" className="inline-flex h-12 items-center rounded-full border border-[var(--line)] px-6 font-semibold">
          Sign in again
        </a>
        <Link href="/" className="inline-flex h-12 items-center rounded-full px-4 font-semibold underline underline-offset-4">
          Home
        </Link>
      </div>
      {error.digest && (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Still stuck? Open an issue with this reference:{" "}
          <code className="rounded bg-[var(--surface)] px-2 py-0.5 font-mono">{error.digest}</code>
        </p>
      )}
    </div>
  );
}
