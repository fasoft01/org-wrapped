import type { Kind } from "./types";

/**
 * Tells the live globe a wrap started. Fire-and-forget: sendBeacon survives the page
 * closing, and nothing about the wrap itself (whose, which org) is sent, only its kind
 * and the device's time zone.
 */
export function trackWrapStart(kind: Kind) {
  if (typeof window === "undefined") return;
  try {
    const params = new URLSearchParams(window.location.search);
    const payload = JSON.stringify({
      kind,
      referrer: document.referrer,
      tag: params.get("ref") ?? params.get("utm_source") ?? "",
      // Where the device thinks it is: corrects GeoIP when a network is registered abroad.
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
    });
    const blob = new Blob([payload], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/activity", blob)) {
      void fetch("/api/activity", {
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Analytics must never break a wrap.
  }
}

/** Which kind of wrap a page path is. */
export function kindOfPath(path: string): Kind {
  if (path.startsWith("/demo")) return "demo";
  if (path.startsWith("/vs/")) return "versus";
  if (/^\/org\/[^/]+\/projects\//.test(path)) return "project";
  if (/^\/org\/[^/]+\/[^/]+/.test(path)) return "member";
  return "year";
}
