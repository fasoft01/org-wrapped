"use client";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-24 sm:px-6">
      <div className="h-2 w-16 rounded-full bg-vermilion" />
      <h1 className="display text-[clamp(36px,6vw,52px)]">Something broke while wrapping</h1>
      <p className="text-lg text-[var(--muted)]">
        It&apos;s on our side, not yours. Try again; if it keeps happening, open an issue with the reference below.
      </p>
      {error.digest && <code className="rounded-lg bg-[var(--surface)] px-3 py-1.5 font-mono text-sm">ref: {error.digest}</code>}
      <button onClick={reset} className="mt-2 h-12 rounded-full bg-[var(--fg)] px-6 font-semibold text-[var(--bg)]">
        Try again
      </button>
    </div>
  );
}
