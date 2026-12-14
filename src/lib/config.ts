import "server-only";
import { DEFAULT_BRANCH_NAMES, type BranchNames } from "./wrap/branches";
import { isValidLogin } from "./github/validate";
import { DEFAULT_SCHEDULE, type WorkSchedule } from "./wrap/types";

/**
 * Every setting the app reads from the environment, validated in one place.
 * See `.env.example` for what each one does.
 */
export interface AppConfig {
  githubClientId: string;
  githubClientSecret: string;
  sessionSecret: string;
  /** Public URL of this deployment, used to build the OAuth callback. */
  baseUrl: string | null;
  /** When set, only these organizations can be opened. Lowercase. */
  allowedOrgs: string[] | null;
  /** "admins": only org owners see the team dashboard and other people's wraps. */
  dashboardAccess: "admins" | "members";
  schedule: WorkSchedule;
  /** Branch names that mean production and development, in priority order. */
  branches: BranchNames;
  /** Development-only shortcut: act as this token without signing in. */
  devToken: string | null;
  /**
   * Token for public username lookups (no sign-in). Must be a classic token with
   * no scopes, so it can only ever read public data; checked before first use.
   */
  publicToken: string | null;
  /**
   * Set when sign-in uses a GitHub App (GITHUB_APP_SLUG) rather than an OAuth app:
   * read-only permissions that GitHub enforces, granted per organization by installing it.
   */
  githubApp: { slug: string; installUrl: string } | null;
  /** Usernames shown on the landing page (avatar wall and featured cards). Lowercase. */
  featuredProfiles: string[];
}

export class ConfigError extends Error {}

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const env = process.env;
  const isProduction = env.NODE_ENV === "production";

  const devToken = !isProduction && env.GITHUB_TOKEN ? env.GITHUB_TOKEN : null;
  const githubClientId = env.GITHUB_CLIENT_ID ?? "";
  const githubClientSecret = env.GITHUB_CLIENT_SECRET ?? "";
  const sessionSecret = env.SESSION_SECRET ?? "";

  if (!devToken) {
    const missing = [
      !githubClientId && "GITHUB_CLIENT_ID",
      !githubClientSecret && "GITHUB_CLIENT_SECRET",
      !sessionSecret && "SESSION_SECRET",
    ].filter(Boolean);
    if (missing.length) {
      throw new ConfigError(`Missing environment variables: ${missing.join(", ")}. Copy .env.example to .env.local and fill them in.`);
    }
  }
  if (sessionSecret && sessionSecret.length < 32) {
    throw new ConfigError("SESSION_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 32");
  }

  cached = {
    githubClientId,
    githubClientSecret,
    sessionSecret: sessionSecret || "development-only-secret-not-for-production!!",
    baseUrl: env.APP_URL ? env.APP_URL.replace(/\/+$/, "") : null,
    allowedOrgs: list(env.ALLOWED_ORGS)?.map((o) => o.toLowerCase()) ?? null,
    dashboardAccess: env.DASHBOARD_ACCESS === "members" ? "members" : "admins",
    schedule: parseSchedule(env),
    branches: {
      production: list(env.PRODUCTION_BRANCHES) ?? DEFAULT_BRANCH_NAMES.production,
      development: list(env.DEV_BRANCHES) ?? DEFAULT_BRANCH_NAMES.development,
    },
    devToken,
    publicToken: env.GITHUB_PUBLIC_TOKEN?.trim() || null,
    githubApp: githubApp(env.GITHUB_APP_SLUG),
    featuredProfiles: [
      ...new Set((list(env.FEATURED_PROFILES) ?? []).map((l) => l.replace(/^@/, "").toLowerCase()).filter(isValidLogin)),
    ].slice(0, 24),
  };
  return cached;
}

function list(value: string | undefined): string[] | null {
  const items = value
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return items?.length ? items : null;
}

function parseSchedule(env: NodeJS.ProcessEnv): WorkSchedule {
  const hour = (value: string | undefined, fallback: number, max: number) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
  };
  const startHour = hour(env.WORK_START_HOUR, DEFAULT_SCHEDULE.startHour, 23);
  const endHour = hour(env.WORK_END_HOUR, DEFAULT_SCHEDULE.endHour, 24);
  const workDays = list(env.WORK_DAYS)
    ?.map(Number)
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 7);
  return {
    startHour,
    endHour: endHour > startHour ? endHour : DEFAULT_SCHEDULE.endHour,
    workDays: workDays?.length ? workDays : DEFAULT_SCHEDULE.workDays,
  };
}

/** The GitHub App's URL name, as in github.com/apps/<slug>. */
function githubApp(value: string | undefined): AppConfig["githubApp"] {
  const slug = value?.trim().toLowerCase();
  if (!slug) return null;
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug))
    throw new ConfigError("GITHUB_APP_SLUG must be the app's URL name, as in github.com/apps/<slug>.");
  return { slug, installUrl: `https://github.com/apps/${slug}/installations/new` };
}
