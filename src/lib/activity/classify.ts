import type { Device } from "./types";

const BOT = /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|python-requests|curl|wget/i;

/** Crawlers and link-preview fetchers that run scripts still aren't people. */
export const isBot = (userAgent: string) => !userAgent || BOT.test(userAgent);

export function deviceOf(userAgent: string): Device {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(userAgent)) return "Tablet";
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(userAgent)) return "Phone";
  return "Desktop";
}

/** Host suffix → the name people know it by. First match wins. */
const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)github\.com$/, "GitHub"],
  [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "X"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)reddit\.com$/, "Reddit"],
  [/(^|\.)news\.ycombinator\.com$/, "Hacker News"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)(t\.me|telegram\.org)$/, "Telegram"],
  [/(^|\.)(slack\.com|slack-redir\.net)$/, "Slack"],
  [/(^|\.)discord(app)?\.com$/, "Discord"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)dev\.to$/, "DEV"],
  [/(^|\.)producthunt\.com$/, "Product Hunt"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/(^|\.)claude\.ai$/, "Claude"],
];

/**
 * Where a visitor came from: a ?ref= / ?utm_source= tag wins, then the referring site.
 * No referrer, or one from this site, is "Direct".
 */
export function sourceOf(referrer: string, tag: string, ownHost: string): string {
  const cleanTag = tag.trim().slice(0, 40);
  if (cleanTag) {
    const t = cleanTag.toLowerCase();
    const known = SOURCES.find(([pattern, name]) => name.toLowerCase() === t || pattern.test(t) || pattern.test(`${t}.com`));
    return known ? known[1] : cleanTag.replace(/^\w/, (c) => c.toUpperCase());
  }
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "Direct";
  }
  if (!host || host === ownHost.toLowerCase().replace(/^www\./, "")) return "Direct";
  const known = SOURCES.find(([pattern]) => pattern.test(host));
  return known ? known[1] : host;
}
