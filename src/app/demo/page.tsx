import type { Metadata } from "next";
import { WrapStory } from "@/components/wrap/story";
import { demoActivity } from "@/lib/demo";
import { computeWrap } from "@/lib/wrap";

export const metadata: Metadata = {
  title: "Demo wrap",
  description: "A sample year-in-code story, made from made-up data. No sign-in needed.",
};

// Fixed demo year so the page is fully static.
const DEMO_YEAR = 2026;

export default function DemoPage() {
  const wrap = computeWrap(demoActivity(DEMO_YEAR), { today: `${DEMO_YEAR}-12-31` });
  return <WrapStory wrap={wrap} backHref="/" imageHref="/api/card/demo" shareLink="/demo" />;
}
