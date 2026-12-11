import type { RawActivity, RawCommit, RawPullRequest, RawReview } from "./wrap/types";

/**
 * A made-up developer's year, generated from a fixed seed so the public demo
 * looks the same on every visit and never touches the GitHub API.
 */
export function demoActivity(year: number): RawActivity {
  const rand = mulberry32(2026);
  const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)];

  const repos = [
    {
      name: "acme/payments-api",
      language: { name: "Java", color: "#b07219" },
      weight: 5,
      production: "main",
      development: "dev",
      live: 0.72,
    },
    {
      name: "acme/web-portal",
      language: { name: "TypeScript", color: "#3178c6" },
      weight: 3,
      production: "main",
      development: "develop",
      live: 0.8,
    },
    { name: "acme/infra", language: { name: "HCL", color: "#844fba" }, weight: 1, production: "main", development: null, live: 1 },
    {
      name: "acme/mobile",
      language: { name: "Kotlin", color: "#A97BFF" },
      weight: 1,
      production: "production",
      development: "main",
      live: 0.55,
    },
  ];
  const messages = [
    "feat: add wallet top-up endpoint",
    "fix: handle null currency on invoices",
    "fix: race in settlement job",
    "feat: export statements as PDF",
    "refactor: split payment service",
    "test: cover refund edge cases",
    "chore: bump spring boot",
    "docs: explain webhook retries",
    "feat: dark mode for the portal",
    "fix: timezone bug in reports",
  ];
  const weighted = repos.flatMap((r) => Array<typeof r>(r.weight).fill(r));

  const commits: RawCommit[] = [];
  const calendar: { date: string; count: number }[] = [];
  const start = Date.UTC(year, 0, 1);
  const days = Math.round((Date.UTC(year, 11, 31) - start) / 86_400_000) + 1;

  for (let d = 0; d < days; d++) {
    const date = new Date(start + d * 86_400_000);
    const iso = date.toISOString().slice(0, 10);
    const weekend = date.getUTCDay() === 0 || date.getUTCDay() === 6;
    // A December holiday, a crunch in the autumn, and quieter weekends.
    const intensity =
      (date.getUTCMonth() === 11 && date.getUTCDate() > 20 ? 0.1 : 1) * (date.getUTCMonth() >= 8 && date.getUTCMonth() <= 10 ? 1.5 : 1);
    const active = rand() < (weekend ? 0.22 : 0.86) * Math.min(1, intensity);
    const count = active ? Math.max(1, Math.round(rand() * 6 * intensity)) : 0;
    calendar.push({ date: iso, count });

    for (let i = 0; i < count; i++) {
      // Daytime work, a busy evening, and a real habit of late nights.
      const roll = rand();
      const hour = roll < 0.42 ? 9 + Math.floor(rand() * 8) : roll < 0.6 ? 18 + Math.floor(rand() * 4) : (22 + Math.floor(rand() * 5)) % 24;
      const minute = Math.floor(rand() * 60);
      const repo = pick(weighted);
      commits.push({
        oid: Math.floor(rand() * 2 ** 32).toString(16),
        authoredDate: `${iso}T${pad(hour)}:${pad(minute)}:00+02:00`,
        message: pick(messages),
        additions: Math.floor(rand() * 220),
        deletions: Math.floor(rand() * 90),
        repository: repo.name,
        url: "#",
      });
    }
  }

  const pullRequests: RawPullRequest[] = Array.from({ length: 142 }, (_, i) => {
    const created = start + Math.floor(rand() * (days - 3)) * 86_400_000 + 9 * 3_600_000;
    const merged = rand() < 0.88 ? created + Math.floor(rand() * 40 + 0.4) * 3_600_000 : null;
    const repo = pick(weighted);
    // Most work targets the dev branch; roughly one in six is a release into production.
    const baseRefName = rand() < 0.17 || !repo.development ? repo.production : repo.development;
    return {
      number: 1000 + i,
      title: i === 7 ? "Rewrite settlement engine to run in parallel" : pick(messages).replace(/^\w+: /, ""),
      url: "#",
      repository: repo.name,
      baseRefName,
      createdAt: new Date(created).toISOString(),
      mergedAt: merged ? new Date(merged).toISOString() : null,
      closedAt: merged ? new Date(merged).toISOString() : null,
      additions: i === 7 ? 4210 : Math.floor(rand() * 600),
      deletions: i === 7 ? 1877 : Math.floor(rand() * 200),
    };
  });

  const teammates = ["tendai", "ruth", "kuda", "nyasha", "tafadzwa", "chipo", "simba"];
  const reviews: RawReview[] = Array.from({ length: 213 }, () => {
    const roll = rand();
    return {
      state: roll < 0.62 ? "APPROVED" : roll < 0.8 ? "CHANGES_REQUESTED" : "COMMENTED",
      submittedAt: new Date(start + Math.floor(rand() * days) * 86_400_000).toISOString(),
      pullRequestAuthor: pick(teammates),
      repository: pick(weighted).name,
    };
  });

  const byRepo = new Map<string, number>();
  for (const c of commits) byRepo.set(c.repository, (byRepo.get(c.repository) ?? 0) + 1);

  const unmergedBranches = [
    {
      repository: "acme/payments-api",
      name: "feat/crypto-payouts",
      lastCommitAt: `${year}-08-14T19:22:00Z`,
      aheadBy: 23,
      hasOpenPullRequest: false,
    },
    {
      repository: "acme/web-portal",
      name: "spike/new-dashboard",
      lastCommitAt: `${year}-10-02T21:05:00Z`,
      aheadBy: 11,
      hasOpenPullRequest: true,
    },
    {
      repository: "acme/payments-api",
      name: "refactor/ledger-v2",
      lastCommitAt: `${year}-05-30T16:40:00Z`,
      aheadBy: 7,
      hasOpenPullRequest: false,
    },
  ];

  return {
    user: { login: "demo-dev", name: "Alex Demo", avatarUrl: "/demo-avatar.svg" },
    year,
    organization: "acme",
    totals: { commits: commits.length, pullRequests: pullRequests.length, reviews: reviews.length, issues: 38, restricted: 0 },
    calendar,
    repositories: repos.map((r) => {
      const commits = byRepo.get(r.name) ?? 0;
      return {
        name: r.name,
        url: "#",
        isPrivate: true,
        language: r.language,
        commits,
        branches: {
          defaultBranch: r.development ?? r.production,
          production: r.production,
          development: r.development,
          productionCommits: Math.round(commits * r.live),
          developmentCommits: r.development ? commits : null,
        },
      };
    }),
    commits,
    pullRequests,
    reviews,
    unmergedBranches,
    recognition: {
      followers: 312,
      sponsors: 4,
      stars: 1284,
      topRepositories: [
        { name: "demo-dev/tiny-cron", url: "https://github.com", stars: 902 },
        { name: "demo-dev/dotfiles", url: "https://github.com", stars: 251 },
        { name: "demo-dev/env-guard", url: "https://github.com", stars: 131 },
      ],
      starsThisYear: { count: 418, atLeast: false },
      badges: ["developer-program", "sponsors"],
    },
    truncated: false,
  };
}

/** The demo avatar inline, for places that can't fetch from this server (the share-card renderer). */
export const DEMO_AVATAR_DATA_URL = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#ffd84a"/><circle cx="100" cy="82" r="38" fill="#121110"/><path d="M30 200c6-44 36-70 70-70s64 26 70 70z" fill="#121110"/><circle cx="86" cy="80" r="6" fill="#ffd84a"/><circle cx="114" cy="80" r="6" fill="#ffd84a"/></svg>',
).toString("base64")}`;

const pad = (n: number) => String(n).padStart(2, "0");

/** Small, fast, seedable PRNG. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
