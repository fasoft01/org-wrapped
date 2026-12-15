import { connection } from "next/server";
import { Suspense } from "react";
import { DeniedNotice } from "@/components/notice";
import { WrapSkeleton } from "@/components/wrap-loader";
import { WrapStory } from "@/components/wrap/story";
import { getPublicWrap } from "@/lib/data";
import { isValidName, parseYear } from "@/lib/github/validate";
import { parseProvider, type Provider } from "@/lib/provider";
import { guarded } from "@/lib/guard";
import { visitorId } from "@/lib/visitor";

export async function generateMetadata({ params }: PageProps<"/u/[login]">) {
  const { login } = await params;
  return { title: `@${decodeURIComponent(login)}'s year in code` };
}

/** Anyone's wrap by username, from public GitHub (or, with ?provider=gitlab, GitLab) activity, without signing in. */
export default function PublicWrapPage({ params, searchParams }: PageProps<"/u/[login]">) {
  return (
    <Suspense fallback={<WrapSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ login }, { year, provider }]) => (
        <PublicWrap
          login={decodeURIComponent(login)}
          yearParam={typeof year === "string" ? year : undefined}
          provider={parseProvider(provider) ?? "github"}
        />
      ))}
    </Suspense>
  );
}

async function PublicWrap({ login, yearParam, provider }: { login: string; yearParam?: string; provider: Provider }) {
  // The default year depends on today's date: read it only once this is a live request.
  await connection();
  const year = parseYear(yearParam);
  if (!isValidName(login, provider, "user")) return <DeniedNotice reason="user-not-found" provider={provider} />;
  const gitlab = provider === "gitlab";
  const query = `year=${year}${gitlab ? "&provider=gitlab" : ""}`;
  return guarded(
    async () => {
      const wrap = await getPublicWrap(login, year, await visitorId(), false, provider);
      return (
        <WrapStory
          wrap={wrap}
          backHref="/"
          imageHref={`/api/card/u/${encodeURIComponent(wrap.user.login)}?${query}`}
          shareLink={`/u/${encodeURIComponent(wrap.user.login)}?${query}`}
          publicNote={
            gitlab
              ? "Public activity only. Sign in with GitLab to count your private work too, and to see your rank in your groups."
              : "Public activity only. Sign in with GitHub to count your private work too, and to see your rank in your organizations."
          }
        />
      );
    },
    undefined,
    provider,
  );
}
