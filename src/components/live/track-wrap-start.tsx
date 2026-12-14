"use client";

import { useEffect } from "react";
import { trackWrapStart } from "@/lib/activity/track";
import type { Kind } from "@/lib/activity/types";

/** For pages that are a wrap the moment they open, such as a head-to-head. */
export function TrackWrapStart({ kind }: { kind: Kind }) {
  useEffect(() => trackWrapStart(kind), [kind]);
  return null;
}
