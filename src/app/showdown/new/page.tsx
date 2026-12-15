import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ShowdownForm } from "@/components/showdown/showdown-form";
import { getGitHubSession } from "@/lib/auth/session";
import { signInPath } from "@/lib/auth/return-to";
import { showdownStore } from "@/lib/showdown/store";

export const metadata = {
  title: "Start a showdown",
  description: "Get your dev crew on one leaderboard. Everyone joins with GitHub, and the ranking is revealed when the time is up.",
};

export default function NewShowdownPage({ searchParams }: PageProps<"/showdown/new">) {
  return (
    <main className="min-h-dvh bg-ink text-paper">
      <div className="mx-auto flex max-w-2xl flex-col gap-10 px-5 py-14 sm:py-20">
        <Link href="/showdown" className="font-mono text-sm text-paper/60 hover:text-paper">
          ← All showdowns
        </Link>
        <header className="flex flex-col gap-4">
          <p className="font-mono text-sm text-sun">$ git showdown --start</p>
          <h1 className="display text-[clamp(44px,9vw,84px)] leading-[0.95]">Who&apos;s the realest dev in the group?</h1>
          <p className="text-lg text-paper/75">
            Start a showdown, drop the link in your group chat, and everyone joins with GitHub. When the clock hits zero, the leaderboard
            drops, nicknames and all.
          </p>
        </header>
        <Suspense fallback={<div className="h-96" />}>
          <Start searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Start({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const { name, mode, visibility } = await searchParams;
  if (!showdownStore()) return <p className="text-paper/75">Showdowns aren&apos;t switched on here yet.</p>;
  const session = await getGitHubSession();
  if (!session) {
    return (
      <div className="flex flex-col items-start gap-3">
        <a
          href={signInPath("/showdown/new", "personal", false, "github")}
          className="inline-flex h-14 items-center rounded-full bg-vermilion px-8 text-lg font-bold text-white"
        >
          Sign in with GitHub to start →
        </a>
        <p className="text-sm text-paper/60">Only asks to read your public profile.</p>
      </div>
    );
  }
  return (
    <ShowdownForm
      initialName={typeof name === "string" ? name.slice(0, 60) : ""}
      initialMode={mode === "sprint" ? "sprint" : "year"}
      initialVisibility={visibility === "private" ? "private" : "public"}
    />
  );
}
