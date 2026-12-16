/**
 * Public project links, shown on the landing page. Forks and self-hosters
 * point them at their own repo with NEXT_PUBLIC_REPO_URL.
 */
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/fasoft01/org-wrapped";

/** Who made this. Forks keep the credit (MIT asks for that much). */
export const AUTHOR = { name: "Farai Matsika", handle: "Fasoft" } as const;
export const AUTHOR_LOGIN = "fasoft01";
export const AUTHOR_URL = `https://github.com/${AUTHOR_LOGIN}`;

/**
 * Where "Coffee & a review" goes: /coffee forwards to the maker's WhatsApp. The number is read from
 * AUTHOR_WHATSAPP on the server, so it is never in the repository or in a page's HTML.
 */
export const COFFEE_URL = "/coffee";
export const REVIEW_MESSAGE = "Hi Fasoft! I just checked out Org Wrapped 🎁 Here's what I think: ";

export const DEPLOY_VERCEL_URL =
  `https://vercel.com/new/clone?repository-url=${encodeURIComponent(REPO_URL)}` +
  `&env=GITHUB_CLIENT_ID,GITHUB_CLIENT_SECRET,SESSION_SECRET,APP_URL` +
  `&envDescription=${encodeURIComponent("Create a GitHub OAuth app, then paste its client ID and secret.")}`;
