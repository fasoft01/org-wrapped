import { connection } from "next/server";
import { Suspense } from "react";
import { Loader } from "@/components/loader";
import { DeniedNotice } from "@/components/notice";
import { VersusBoard } from "@/components/versus-board";
import { getConfig } from "@/lib/config";
import { getPublicWrap } from "@/lib/data";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { visitorId } from "@/lib/visitor";

export async function generateMetadata({ params, searchParams }: PageProps<"/vs/[a]/[b]">) {
  const [{ a, b }, { year }] = await Promise.all([params, searchParams]);
  const [left, right] = [decodeURIComponent(a), decodeURIComponent(b)];
  const title = `@${left} vs @${right}`;
  if (!isValidLogin(left) || !isValidLogin(right)) return { title };
  // A pasted link previews as the match-up card (WhatsApp, X, Slack...). Previews need an absolute URL.
  const base = getConfig().baseUrl;
  const query = typeof year === "string" ? `?year=${encodeURIComponent(year)}` : "";
  const image = base ? { url: `${base}/api/card/vs/${left}/${right}${query}`, width: 1080, height: 1350 } : undefined;
  const description = `Head to head on GitHub: who had the bigger year? Compare yourself with anyone.`;
  return {
    title,
    description,
    openGraph: { title, description, images: image ? [image] : undefined },
    twitter: { card: "summary_large_image" as const, title, description, images: image ? [image.url] : undefined },
  };
}

const STEPS = ["Reading both years…", "Counting commits…", "Comparing streaks…", "Calling the winner…"];

export default function VersusPage({ params, searchParams }: PageProps<"/vs/[a]/[b]">) {
  return (
    <div className="min-h-dvh bg-ink text-paper">
      <Suspense
        fallback={
          <div className="grid min-h-dvh place-items-center px-6">
            <Loader title="Head to head…" steps={STEPS} tone="dark" />
          </div>
        }
      >
        {Promise.all([params, searchParams]).then(([{ a, b }, { year, recheck }]) => (
          <Versus
            a={decodeURIComponent(a)}
            b={decodeURIComponent(b)}
            yearParam={typeof year === "string" ? year : undefined}
            recheck={recheck === "1"}
          />
        ))}
      </Suspense>
    </div>
  );
}

async function Versus({ a, b, yearParam, recheck }: { a: string; b: string; yearParam?: string; recheck: boolean }) {
  // The default year depends on today's date: read it only once this is a live request.
  await connection();
  const year = parseYear(yearParam);
  if (!isValidLogin(a) || !isValidLogin(b)) return <DeniedNotice reason="user-not-found" />;
  return guarded(async () => {
    const visitor = await visitorId();
    const [left, right] = await Promise.all([getPublicWrap(a, year, visitor, recheck), getPublicWrap(b, year, visitor, recheck)]);
    return <VersusBoard left={left} right={right} year={year} />;
  });
}
