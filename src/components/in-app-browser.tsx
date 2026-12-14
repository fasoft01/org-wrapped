"use client";

import { useEffect, useState } from "react";

/** Social apps open links in their own browser, which has none of the person's sign-ins. */
const IN_APP = /(FBAN|FBAV|FB_IAB|Instagram|WhatsApp|LinkedInApp|Line\/|Snapchat|TikTok|BytedanceWebview|Twitter|GSA\/.*Mobile)/i;

/**
 * Tells people inside an app's built-in browser that GitHub won't know them
 * there, and offers to copy the link for Chrome or Safari, where it will.
 */
export function InAppBrowserNote({ tone = "light" }: { tone?: "light" | "dark" }) {
  const [inApp, setInApp] = useState(false);
  const [copied, setCopied] = useState(false);

  // The user agent is only known in the browser.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the browser once, after mount
    setInApp(IN_APP.test(navigator.userAgent));
  }, []);
  if (!inApp) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="note"
      className={`flex flex-col gap-3 rounded-2xl border-2 border-dashed p-4 text-sm sm:flex-row sm:items-center sm:justify-between ${
        tone === "dark" ? "border-sun/60 text-paper" : "border-sun bg-sun/15"
      }`}
    >
      <p>
        <strong>You&apos;re in an app&apos;s built-in browser,</strong> so GitHub will ask for your password. Open this page in Chrome or
        Safari, where you&apos;re already signed in to GitHub. Or just use your username below.
      </p>
      <button onClick={copy} className="h-10 shrink-0 rounded-full bg-[var(--fg)] px-4 font-semibold text-[var(--bg)]">
        {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}
