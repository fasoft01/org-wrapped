import { connection } from "next/server";
import { Suspense } from "react";
import { Loader } from "@/components/loader";
import { DeniedNotice } from "@/components/notice";
import { VersusBoard } from "@/components/versus-board";
import { getPublicWrap } from "@/lib/data";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { visitorId } from "@/lib/visitor";

export async function generateMetadata({ params }: PageProps<"/vs/[a]/[b]">) {
  const { a, b } = await params;
  return { title: `@${decodeURIComponent(a)} vs @${decodeURIComponent(b)}` };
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
