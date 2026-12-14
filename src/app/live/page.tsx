import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/brand";
import { LiveBoard } from "@/components/live/live-board";

export const metadata: Metadata = {
  title: "Live",
  description: "Where developers are unwrapping their year right now, on a globe you can spin.",
};

/** The live globe. Static shell; the data comes from /api/activity in the browser. */
export default function LivePage() {
  return (
    <div className="flex min-h-dvh flex-col bg-night text-paper [color-scheme:dark] lg:h-dvh">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(50%_60%_at_70%_50%,rgba(255,74,28,0.13),transparent_70%)]" />
      <header className="relative z-20 mx-auto flex w-full max-w-[90rem] items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Org Wrapped home">
          <LogoMark className="size-7" />
          <span className="display text-2xl">Org Wrapped</span>
        </Link>
        <Link
          href="/start"
          className="inline-flex h-10 items-center rounded-full bg-paper px-5 text-sm font-semibold text-ink transition hover:bg-white"
        >
          Unwrap yours
        </Link>
      </header>
      <main className="relative mx-auto flex min-h-0 w-full max-w-[90rem] flex-1 flex-col px-4 pb-6 sm:px-6">
        <LiveBoard />
      </main>
    </div>
  );
}
