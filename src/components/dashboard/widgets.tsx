import { Avatar } from "@/components/ui";
import type { LeaderboardRow } from "./leaderboard";

type AwardKey = "commits" | "mergedPullRequests" | "reviewedForOthers" | "longestStreak" | "activeDays";

export function Kpi({ value, label, className }: { value: number; label: string; className: string }) {
  return (
    <div className={`rounded-3xl p-6 ${className}`}>
      <div className="display tabular text-[clamp(48px,5vw,68px)]">{value.toLocaleString("en")}</div>
      <div className="font-semibold opacity-85">{label}</div>
    </div>
  );
}

export function TeamMonths({ months }: { months: number[] }) {
  const max = Math.max(1, ...months);
  const peak = months.indexOf(Math.max(...months));
  const labels = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return (
    <div className="mt-6 grid h-52 grid-cols-12 items-end gap-2">
      {months.map((v, i) => (
        <div key={i} className="group flex h-full flex-col items-center justify-end gap-2">
          <span className="tabular text-xs text-[var(--muted)] opacity-0 transition group-hover:opacity-100">{v.toLocaleString("en")}</span>
          <div
            className={`w-full rounded-t-lg ${i === peak ? "bg-vermilion" : "bg-[var(--fg)] opacity-80"}`}
            style={{ height: `${Math.max(2, (v / max) * 100)}%` }}
            title={`${labels[i]}: ${v.toLocaleString("en")}`}
          />
          <span className="text-xs font-semibold text-[var(--muted)]">{labels[i][0]}</span>
        </div>
      ))}
    </div>
  );
}

export function Awards({ members }: { members: LeaderboardRow[] }) {
  const top = (key: AwardKey) => {
    const best = members.reduce<LeaderboardRow | null>((b, m) => (m[key] > (b?.[key] ?? 0) ? m : b), null);
    return best ? { member: best, value: best[key] } : null;
  };
  const awards = [
    { title: "Commit Champion", award: top("commits"), unit: "commits" },
    { title: "Merge Master", award: top("mergedPullRequests"), unit: "PRs merged" },
    { title: "Review Hero", award: top("reviewedForOthers"), unit: "reviews" },
    { title: "Iron Streak", award: top("longestStreak"), unit: "days in a row" },
    { title: "Always There", award: top("activeDays"), unit: "active days" },
  ].filter((a) => a.award);

  return (
    <div className="rounded-3xl bg-ink p-6 text-paper">
      <h2 className="display text-3xl">Team awards</h2>
      <ul className="mt-4 flex flex-col divide-y divide-white/10">
        {awards.map(({ title, award, unit }) => (
          <li key={title} className="flex items-center gap-3 py-3">
            {award!.member.anonymous ? (
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10 text-paper/60" aria-hidden="true">
                ?
              </span>
            ) : (
              <Avatar src={award!.member.avatarUrl} alt="" size={40} />
            )}
            <div className="flex-1">
              <div className="text-xs font-bold tracking-wider text-sun uppercase">{title}</div>
              <div className="font-semibold">
                {award!.member.anonymous ? (
                  <span className="text-paper/60">A teammate</span>
                ) : award!.member.isViewer ? (
                  "You!"
                ) : (
                  (award!.member.name ?? award!.member.login)
                )}
              </div>
            </div>
            <div className="text-right">
              <div className="display tabular text-2xl">{award!.value.toLocaleString("en")}</div>
              <div className="text-xs text-paper/60">{unit}</div>
            </div>
          </li>
        ))}
        {awards.length === 0 && <li className="py-3 text-paper/70">No activity yet this year.</li>}
      </ul>
    </div>
  );
}
