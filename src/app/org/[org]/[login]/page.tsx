import { Suspense } from "react";
import { WrapLoader, WrapSkeleton } from "@/components/wrap-loader";

export async function generateMetadata({ params }: PageProps<"/org/[org]/[login]">) {
  const { login } = await params;
  return { title: `@${decodeURIComponent(login)}'s wrap` };
}

export default function MemberWrapPage({ params, searchParams }: PageProps<"/org/[org]/[login]">) {
  return (
    <Suspense fallback={<WrapSkeleton />}>
      {Promise.all([params, searchParams]).then(([{ org, login }, { year, project, repos }]) => (
        <WrapLoader
          org={decodeURIComponent(org)}
          login={decodeURIComponent(login)}
          yearParam={year}
          project={typeof project === "string" ? project : undefined}
          repos={typeof repos === "string" ? repos : undefined}
        />
      ))}
    </Suspense>
  );
}
