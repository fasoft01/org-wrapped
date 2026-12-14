import { connection } from "next/server";
import { Suspense } from "react";
import { DeniedNotice } from "@/components/notice";
import { WrapSkeleton } from "@/components/wrap-loader";
import { WrapStory } from "@/components/wrap/story";
import { getPublicWrap } from "@/lib/data";
import { isValidLogin, parseYear } from "@/lib/github/validate";
import { guarded } from "@/lib/guard";
import { visitorId } from "@/lib/visitor";

export async function generateMetadata({ params }: PageProps<"/u/[login]">) {
  const { login } = await params;
  return { title: `@${decodeURIComponent(login)}'s year in code` };
}

/** Anyone's wrap by username, from public GitHub activity, without signing in. */
export default function PublicWrapPage({ params, searchParams }: PageProps<"/u/[login]">) {
  return (
    <Suspense fallback={<WrapSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ login }, { year }]) => (
        <PublicWrap login={decodeURIComponent(login)} yearParam={typeof year === "string" ? year : undefined} />
      ))}
    </Suspense>
  );
}

async function PublicWrap({ login, yearParam }: { login: string; yearParam?: string }) {
  // The default year depends on today's date: read it only once this is a live request.
  await connection();
  const year = parseYear(yearParam);
  if (!isValidLogin(login)) return <DeniedNotice reason="user-not-found" />;
  return guarded(async () => {
    const wrap = await getPublicWrap(login, year, await visitorId());
    return (
      <WrapStory
        wrap={wrap}
        backHref="/"
        imageHref={`/api/card/u/${encodeURIComponent(wrap.user.login)}?year=${year}`}
        shareLink={`/u/${encodeURIComponent(wrap.user.login)}?year=${year}`}
        publicNote="Public activity only. Sign in with GitHub to count your private work too, and to see your rank in your organizations."
      />
    );
  });
}
