/* eslint-disable @next/next/no-img-element -- Satori renders plain <img>, not next/image. */
import { ordinal, type Player, type RankedPlayer, type Results, type Showdown } from "../showdown/logic";
import type { Trophy } from "../showdown/trophies";
import { avatarAt, mix } from "./designs";

/**
 * A showdown as one 1080 x 1350 image. Before the reveal it's the invite (who's in, when the
 * results drop); after, it's the podium with nicknames. Solid colours only, like the other cards.
 */

const INK = "#121110";
const PAPER = "#f6f2ea";
const SUN = "#ffd84a";
const VERMILION = "#ff4a1c";
const DISPLAY = { fontFamily: "Display", fontWeight: 900 } as const;
const MONO = { fontFamily: "Mono" } as const;
const MUTED = mix(PAPER, INK, 0.6);
const PANEL = mix(PAPER, INK, 0.07);

function Frame({ showdown, label, site, children }: { showdown: Showdown; label: string; site: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: INK,
        color: PAPER,
        padding: 72,
        fontFamily: "Text",
      }}
    >
      <div style={{ ...MONO, display: "flex", justifyContent: "space-between", fontSize: 26, color: MUTED }}>
        <div style={{ display: "flex" }}>SHOWDOWN · {showdown.code}</div>
        <div style={{ display: "flex", color: SUN }}>{label}</div>
      </div>
      <div style={{ ...DISPLAY, display: "flex", fontSize: showdown.name.length > 30 ? 84 : 108, lineHeight: 0.95, marginTop: 40 }}>
        {showdown.name}
      </div>
      {children}
      <div style={{ ...MONO, display: "flex", justifyContent: "space-between", marginTop: "auto", fontSize: 26, color: MUTED }}>
        <div style={{ display: "flex" }}>
          {site}/s/{showdown.code}
        </div>
        <div style={{ display: "flex" }}>Org Wrapped</div>
      </div>
    </div>
  );
}

export function ShowdownInviteCard({ showdown, players, site }: { showdown: Showdown; players: Player[]; site: string }) {
  const shown = [...players].sort((a, b) => a.joinedAt - b.joinedAt).slice(0, 10);
  const when = new Date(showdown.endsAt).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
  return (
    <Frame showdown={showdown} label={showdown.mode === "sprint" ? "SPRINT" : `${showdown.year} SO FAR`} site={site}>
      <div style={{ display: "flex", fontSize: 40, color: MUTED, marginTop: 28 }}>Started by @{showdown.createdBy}</div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 64, padding: "40px 48px", background: PANEL, borderRadius: 36 }}>
        <div style={{ ...MONO, display: "flex", fontSize: 26, color: MUTED }}>THE LEADERBOARD DROPS</div>
        <div style={{ ...DISPLAY, display: "flex", fontSize: 76, color: SUN, marginTop: 8 }}>{when}</div>
      </div>
      <div style={{ display: "flex", alignItems: "center", marginTop: 64 }}>
        {shown.map((p, i) => (
          <img
            alt=""
            key={p.login}
            src={avatarAt(p.avatarUrl, 160)}
            width={104}
            height={104}
            style={{ borderRadius: 52, border: `6px solid ${INK}`, marginLeft: i === 0 ? 0 : -28 }}
          />
        ))}
        <div style={{ display: "flex", fontSize: 40, fontWeight: 700, marginLeft: shown.length ? 28 : 0 }}>
          {players.length === 0 ? "Be the first in" : `${players.length} ${players.length === 1 ? "dev is" : "devs are"} in`}
        </div>
      </div>
      <div style={{ ...DISPLAY, display: "flex", fontSize: 64, color: VERMILION, marginTop: 72 }}>Think you&apos;d top it? Join →</div>
    </Frame>
  );
}

export function ShowdownPodiumCard({ showdown, results, site }: { showdown: Showdown; results: Results; site: string }) {
  const top = results.ranking.slice(0, 3);
  const order = [top[1], top[0], top[2]].filter((p): p is RankedPlayer => Boolean(p));
  const score = (p: RankedPlayer) =>
    showdown.mode === "sprint" ? `${p.score.toLocaleString("en")} pts` : `${p.score.toLocaleString("en")} contributions`;
  return (
    <Frame showdown={showdown} label="RESULTS" site={site}>
      <div style={{ display: "flex", fontSize: 40, color: MUTED, marginTop: 28 }}>
        {results.ranking.length} devs · {showdown.mode === "sprint" ? "Sprint" : `${showdown.year} so far`}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "center", marginTop: 72 }}>
        {order.map((p) => {
          const first = p.place === 1;
          const size = first ? 200 : 150;
          const block = first ? 300 : p.place === 2 ? 220 : 160;
          return (
            <div key={p.login} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 300, margin: "0 12px" }}>
              <img
                alt=""
                src={avatarAt(p.avatarUrl, 320)}
                width={size}
                height={size}
                style={{ borderRadius: size / 2, border: `8px solid ${first ? SUN : PANEL}` }}
              />
              <div style={{ display: "flex", fontSize: 34, fontWeight: 700, marginTop: 18 }}>
                @{p.login.length > 14 ? `${p.login.slice(0, 13)}…` : p.login}
              </div>
              <div style={{ display: "flex", fontSize: 28, color: SUN, marginTop: 6, textAlign: "center", justifyContent: "center" }}>
                {p.nickname.title}
              </div>
              <div style={{ ...MONO, display: "flex", fontSize: 22, color: MUTED, marginTop: 6 }}>{score(p)}</div>
              <div
                style={{
                  ...DISPLAY,
                  display: "flex",
                  justifyContent: "center",
                  width: "100%",
                  height: block,
                  marginTop: 20,
                  paddingTop: 20,
                  fontSize: 88,
                  background: first ? SUN : PANEL,
                  color: first ? INK : PAPER,
                  borderRadius: "28px 28px 0 0",
                }}
              >
                {ordinal(p.place)}
              </div>
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

/**
 * One player's card from a finished showdown, whatever their place: where they came, their
 * nickname, their numbers, the side prizes they won and their badges. Made for a phone status.
 */
export function ShowdownPlayerCard({ trophy: t, site }: { trophy: Trophy; site: string }) {
  const showdown = { code: t.code, name: t.name } as Showdown;
  const podium = t.place <= 3;
  const stats: [string, string][] =
    t.mode === "sprint" && t.sprint
      ? [
          ["POINTS", t.sprint.points.toLocaleString("en")],
          ["COMMITS", t.sprint.commits.toLocaleString("en")],
          ["PRS OPENED", t.sprint.pullRequests.toLocaleString("en")],
          ["REVIEWS", t.sprint.reviews.toLocaleString("en")],
        ]
      : [
          ["CONTRIBUTIONS", t.stats.contributions.toLocaleString("en")],
          ["LONGEST STREAK", `${t.stats.longestStreak}d`],
          ["ACTIVE DAYS", t.stats.activeDays.toLocaleString("en")],
          ["PRS MERGED", t.stats.pullRequestsMerged.toLocaleString("en")],
        ];
  return (
    <Frame showdown={showdown} label={`${ordinal(t.place)} OF ${t.of}`} site={site}>
      <div style={{ display: "flex", alignItems: "center", marginTop: 44 }}>
        <img
          alt=""
          src={avatarAt(t.avatarUrl, 320)}
          width={170}
          height={170}
          style={{ borderRadius: 85, border: `8px solid ${podium ? SUN : PANEL}` }}
        />
        <div style={{ display: "flex", flexDirection: "column", marginLeft: 36, flex: 1 }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>
            @{t.login.length > 18 ? `${t.login.slice(0, 17)}…` : t.login}
          </div>
          <div style={{ display: "flex", fontSize: 40, color: SUN, marginTop: 8 }}>{t.nickname.title}</div>
        </div>
        <div style={{ ...DISPLAY, display: "flex", fontSize: 150, lineHeight: 1, color: podium ? SUN : PAPER }}>{ordinal(t.place)}</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", marginTop: 44 }}>
        {stats.map(([label, value], i) => (
          <div
            key={label}
            style={{
              display: "flex",
              flexDirection: "column",
              width: 452,
              padding: "26px 32px",
              background: PANEL,
              borderRadius: 28,
              marginRight: i % 2 === 0 ? 24 : 0,
              marginTop: i >= 2 ? 24 : 0,
            }}
          >
            <div style={{ ...MONO, display: "flex", fontSize: 22, color: MUTED }}>{label}</div>
            <div style={{ ...DISPLAY, display: "flex", fontSize: 72, marginTop: 4 }}>{value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 36 }}>
        {t.awards.slice(0, 3).map((a) => (
          <div key={a.id} style={{ display: "flex", alignItems: "center", fontSize: 36, marginTop: 10 }}>
            <div style={{ display: "flex", marginRight: 18 }}>{a.emoji}</div>
            <div style={{ display: "flex", fontWeight: 700 }}>{a.title}</div>
            <div style={{ display: "flex", color: MUTED, marginLeft: 16 }}>{a.detail}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", marginTop: 28 }}>
        {t.badges.map((b) => (
          <div
            key={b.id}
            style={{
              display: "flex",
              alignItems: "center",
              fontSize: 30,
              padding: "12px 24px",
              borderRadius: 999,
              background: b.id === "champion" ? SUN : PANEL,
              color: b.id === "champion" ? INK : PAPER,
              marginRight: 14,
              marginTop: 12,
            }}
          >
            {b.emoji} {b.title}
          </div>
        ))}
      </div>
    </Frame>
  );
}
