import type { Metadata } from "next";
import { Suspense } from "react";
import { WrapLoader, WrapSkeleton } from "@/components/wrap-loader";

export const metadata: Metadata = { title: "My wrap" };

export default function MyWrapPage({ searchParams }: PageProps<"/me">) {
  return (
    <Suspense fallback={<WrapSkeleton />}>
      {searchParams.then(({ year }) => (
        <WrapLoader org={null} login={null} yearParam={year} />
      ))}
    </Suspense>
  );
}
