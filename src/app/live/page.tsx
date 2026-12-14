import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/brand";
import { LiveBoard } from "@/components/live/live-board";

export const metadata: Metadata = {
  title: "Live",
  description: "Where wraps are opening right now, on a globe you can spin.",
};

/** The live globe. Static shell; the data comes from /api/activity in the browser. */
export default function LivePage() {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Org Wrapped home">
          <LogoMark className="size-7" />
          <span className="display text-2xl">Org Wrapped</span>
        </Link>
        <Link
          href="/start"
          className="inline-flex h-11 items-center rounded-full bg-vermilion px-5 text-sm font-semibold text-white transition hover:-translate-y-0.5"
        >
          Unwrap yours
        </Link>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-10 sm:px-6">
        <LiveBoard />
      </main>
    </div>
  );
}
