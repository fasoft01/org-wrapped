import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ShowdownLobby } from "@/components/showdown/showdown-lobby";
import { ShowdownResults } from "@/components/showdown/showdown-results";
import { RefreshSoon } from "@/components/showdown/showdown-live";
import { Loader } from "@/components/loader";
import { MakerCoffee } from "@/components/maker-coffee";
import { getGitHubSession } from "@/lib/auth/session";
import { getConfig } from "@/lib/config";
import { hasEnded, isCode } from "@/lib/showdown/logic";
import { liveResults, loadShowdown, revealResults } from "@/lib/showdown/service";
import { showdownStore } from "@/lib/showdown/store";

export async function generateMetadata({ params }: PageProps<"/s/[code]">) {
  const code = (await params).code.toUpperCase();
  const store = showdownStore();
  const showdown = store && isCode(code) ? await store.get(code) : null;
  if (!showdown) return { title: "Showdown" };
  const title = `${showdown.name} · Showdown`;
  const description = `A GitHub showdown started by @${showdown.createdBy}. Join with your GitHub and see where you rank.`;
  const base = getConfig().baseUrl;
  const image = base ? `${base}/api/card/showdown/${code}` : undefined;
  return {
    title,
    description,
    openGraph: { title, description, images: image ? [{ url: image, width: 1080, height: 1350 }] : undefined },
    twitter: { card: "summary_large_image" as const, title, description, images: image ? [image] : undefined },
  };
}

export default function ShowdownPage({ params }: PageProps<"/s/[code]">) {
  return (
    <main className="min-h-dvh bg-ink text-paper">
      <Suspense
        fallback={
          <div className="grid min-h-dvh place-items-center px-6">
            <Loader title="Entering the arena…" steps={["Finding the showdown…", "Counting who's in…"]} tone="dark" />
          </div>
        }
      >
        <Showdown params={params} />
      </Suspense>
      <MakerCoffee className="mx-auto max-w-5xl px-4 pb-14 sm:px-5" />
    </main>
  );
}

async function Showdown({ params }: { params: Promise<{ code: string }> }) {
  await connection();
  const code = (await params).code.toUpperCase();
  const loaded = await loadShowdown(code);
  if (!loaded) notFound();
  const { showdown, players, store } = loaded;
  const session = await getGitHubSession();

  if (!hasEnded(showdown)) {
    const live = await liveResults(showdown, players, store);
    return (
      <ShowdownLobby showdown={showdown} live={live} viewer={session ? { login: session.login, avatarUrl: session.avatarUrl } : null} />
    );
  }
  const results = await revealResults(showdown, players, store);
  if (!results) {
    return (
      <div className="grid min-h-dvh place-items-center px-6">
        <RefreshSoon />
        <Loader title="Tallying the scores…" steps={["Reading everyone's work…", "Settling ties…", "Polishing the podium…"]} tone="dark" />
      </div>
    );
  }
  return <ShowdownResults showdown={showdown} results={results} viewer={session?.login ?? null} />;
}
