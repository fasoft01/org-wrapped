/* eslint-disable @next/next/no-img-element -- Satori renders plain <img>, not next/image. */
import type { Wrap } from "../wrap/types";
import { compareWraps } from "../wrap/versus";
import { avatarAt, mix } from "./designs";

/**
 * The head-to-head as one shareable 1080 x 1350 image: both people, the verdict and the scored
 * stats. Solid colours only (no opacity, no clipping): both make the renderer paint full layers.
 */

const INK = "#121110";
const PAPER = "#f6f2ea";
const LEFT = "#ff4a1c";
const RIGHT = "#1f3cff";
const RIGHT_TEXT = "#8ea0ff";
const SUN = "#ffd84a";
const DISPLAY = { fontFamily: "Display", fontWeight: 900 } as const;
const MONO = { fontFamily: "Mono" } as const;
const fmt = (n: number) => n.toLocaleString("en");

export function versusVerdict(left: Wrap, right: Wrap): string {
  const v = compareWraps(left, right);
  if (v.winner === "tie") return `A dead heat, ${v.score.a}–${v.score.b}`;
  const winner = v.winner === "a" ? left : right;
  return `@${winner.user.login} wins ${Math.max(v.score.a, v.score.b)}–${Math.min(v.score.a, v.score.b)}`;
}

export function VersusCard({ left, right, site }: { left: Wrap; right: Wrap; site: string }) {
  const v = compareWraps(left, right);
  const sides = [
    { w: left, ring: LEFT, text: LEFT, privateWork: v.privateWork.a },
    { w: right, ring: RIGHT, text: RIGHT_TEXT, privateWork: v.privateWork.b },
  ];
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
      <div style={{ ...MONO, display: "flex", justifyContent: "space-between", fontSize: 26, color: mix(PAPER, INK, 0.6) }}>
        <div style={{ display: "flex" }}>HEAD TO HEAD</div>
        <div style={{ display: "flex" }}>{String(left.year)}</div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 56 }}>
        {/* Left, VS, right in source order: the renderer ignores CSS order. */}
        {[sides[0], null, sides[1]].map((side) =>
          side === null ? (
            <div key="vs" style={{ ...DISPLAY, display: "flex", fontSize: 120, color: SUN }}>
              VS
            </div>
          ) : (
            <Contender key={side.w.user.login} {...side} />
          ),
        )}
      </div>

      <div style={{ ...DISPLAY, display: "flex", justifyContent: "center", fontSize: 76, color: SUN, marginTop: 56, textAlign: "center" }}>
        {versusVerdict(left, right)}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 34, marginTop: 52 }}>
        {v.rows.map((r) => {
          const total = r.a + r.b;
          const share = total === 0 ? 50 : Math.min(92, Math.max(8, (r.a / total) * 100));
          return (
            <div key={r.label} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
                <div style={{ ...DISPLAY, display: "flex", fontSize: 64, color: r.winner === "b" ? mix(PAPER, INK, 0.45) : PAPER }}>
                  {fmt(r.a)}
                </div>
                <div style={{ ...MONO, display: "flex", fontSize: 26, color: mix(PAPER, INK, 0.65) }}>{r.label}</div>
                <div style={{ ...DISPLAY, display: "flex", fontSize: 64, color: r.winner === "a" ? mix(PAPER, INK, 0.45) : PAPER }}>
                  {fmt(r.b)}
                </div>
              </div>
              <div style={{ display: "flex", height: 16, marginTop: 10 }}>
                <div style={{ display: "flex", width: `${share}%`, background: LEFT, borderRadius: "8px 0 0 8px" }} />
                <div style={{ display: "flex", width: `${100 - share}%`, background: RIGHT, borderRadius: "0 8px 8px 0" }} />
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: "auto",
          paddingTop: 28,
          borderTop: `2px solid ${mix(PAPER, INK, 0.25)}`,
          fontSize: 26,
        }}
      >
        <div style={{ ...DISPLAY, display: "flex", fontSize: 36 }}>Org Wrapped</div>
        <div style={{ ...MONO, display: "flex", color: mix(PAPER, INK, 0.75) }}>{`who'd beat you? ${site}`}</div>
      </div>
    </div>
  );
}

function Contender({ w, ring, text, privateWork }: { w: Wrap; ring: string; text: string; privateWork: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 380 }}>
      <img
        src={avatarAt(w.user.avatarUrl, 320)}
        width={200}
        height={200}
        style={{ borderRadius: 200, border: `10px solid ${ring}` }}
        alt=""
      />
      <div style={{ ...DISPLAY, display: "flex", fontSize: 56, marginTop: 24, lineHeight: 1 }}>
        {truncate(w.user.name ?? w.user.login, 14)}
      </div>
      <div
        style={{ ...MONO, display: "flex", fontSize: 26, marginTop: 10, color: mix(PAPER, INK, 0.65) }}
      >{`@${truncate(w.user.login, 18)}`}</div>
      <div style={{ display: "flex", fontSize: 26, marginTop: 8, fontWeight: 600, color: text }}>{truncate(w.nickname.title, 22)}</div>
      <div
        style={{
          ...MONO,
          display: "flex",
          marginTop: 14,
          padding: "4px 16px",
          borderRadius: 40,
          fontSize: 20,
          background: privateWork ? "#173826" : mix(PAPER, INK, 0.12),
          color: privateWork ? "#3ddc84" : mix(PAPER, INK, 0.7),
        }}
      >
        {privateWork ? "includes private work" : "public work only"}
      </div>
    </div>
  );
}

const truncate = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
