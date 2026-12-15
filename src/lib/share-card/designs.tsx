/* eslint-disable @next/next/no-img-element -- Satori renders plain <img>, not next/image. */
import { summaryStats } from "../wrap/summary";
import type { Wrap } from "../wrap/types";
import { CARD_COLORS, type CardColor, type CardColorId, type CardStyle } from "./options";

/**
 * Share-card layouts for Satori (next/og): flexbox only, inline styles only,
 * every element with more than one child needs display:flex. 1080 x 1350.
 */

const DISPLAY = { fontFamily: "Display", fontWeight: 900 } as const;
const MONO = { fontFamily: "Mono" } as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const fmt = (n: number) => n.toLocaleString("en");

/** Dark text on light colours, light text on dark ones. */
function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.5 ? "#121110" : "#ffffff";
}
/**
 * `fg` laid over `bg` at `alpha`, as one solid colour. Use it instead of `opacity` on shapes: the
 * renderer paints every semi-transparent element on its own full-size layer, which made cards with
 * hundreds of faded squares take seconds to draw.
 */
export function mix(fg: string, bg: string, alpha: number): string {
  const hex = /^#[0-9a-f]{6}$/i;
  if (!hex.test(fg) || !hex.test(bg)) return fg;
  const channel = (i: number) =>
    Math.round(parseInt(fg.slice(i, i + 2), 16) * alpha + parseInt(bg.slice(i, i + 2), 16) * (1 - alpha))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}
const clock = (h: number | null) => (h === null ? "–" : `${String(h).padStart(2, "0")}:00`);

/** GitHub avatars take a size parameter; inline data URLs are used as they are. */
export function avatarAt(url: string, size: number): string {
  if (url.startsWith("data:")) return url;
  return `${url}${url.includes("?") ? "&" : "?"}s=${size}`;
}

export function ShareCard({ wrap, style, color }: { wrap: Wrap; style: CardStyle; color: CardColorId }) {
  const c = CARD_COLORS[color];
  if (style === "bento") return <Bento w={wrap} c={c} />;
  if (style === "terminal") return <Terminal w={wrap} c={c} />;
  return <Poster w={wrap} c={c} />;
}

// ---------------------------------------------------------------- poster

function Poster({ w, c }: { w: Wrap; c: CardColor }) {
  const stats = summaryStats(w);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: c.bg,
        color: c.fg,
        padding: 80,
        fontFamily: "Text",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        <img
          src={avatarAt(w.user.avatarUrl, 240)}
          width={120}
          height={120}
          style={{ borderRadius: 120, border: `6px solid ${c.fg}` }}
          alt=""
        />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 44, fontWeight: 600 }}>{w.user.name ?? w.user.login}</div>
          <div style={{ fontSize: 30, opacity: 0.85 }}>{`@${w.user.login}${w.organization ? ` · ${w.organization}` : ""}`}</div>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: 80 }}>
        <div style={{ fontSize: 40, fontWeight: 600 }}>{`My ${w.year} in code. I was`}</div>
        <div style={{ ...DISPLAY, fontSize: 150, lineHeight: 0.9, color: c.accent, letterSpacing: -3, marginTop: 12 }}>
          {w.nickname.title}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", marginTop: "auto", rowGap: 48 }}>
        {stats.map(({ value, label }) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", width: "33.33%" }}>
            <div style={{ ...DISPLAY, fontSize: 104, lineHeight: 1, letterSpacing: -1 }}>{value}</div>
            <div style={{ fontSize: 28, opacity: 0.9 }}>{label}</div>
          </div>
        ))}
      </div>

      <Footer w={w} rule={`3px solid ${c.fg}55`} />
    </div>
  );
}

function Footer({ w, rule, mono = false }: { w: Wrap; rule: string; mono?: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        marginTop: 64,
        paddingTop: 28,
        borderTop: rule,
        fontSize: 28,
        ...(mono ? MONO : {}),
      }}
    >
      <div style={{ ...(mono ? { fontWeight: 700 } : DISPLAY), display: "flex", fontSize: mono ? 28 : 36 }}>Org Wrapped</div>
      <div style={{ display: "flex", opacity: 0.85 }}>{`${w.year} · @${w.user.login}`}</div>
    </div>
  );
}

// ---------------------------------------------------------------- bento

function Tile({
  label,
  children,
  bg,
  fg,
  grow = 1,
  height,
}: {
  label: string;
  children: React.ReactNode;
  bg: string;
  fg: string;
  grow?: number;
  height: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        flexGrow: grow,
        flexBasis: 0,
        height,
        background: bg,
        color: fg,
        borderRadius: 32,
        padding: 28,
      }}
    >
      <div style={{ ...MONO, display: "flex", fontSize: 20, letterSpacing: 2, opacity: 0.75 }}>{label.toUpperCase()}</div>
      <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "flex-end" }}>{children}</div>
    </div>
  );
}

function Bento({ w, c }: { w: Wrap; c: CardColor }) {
  const dark = c.bg === CARD_COLORS.ink.bg;
  const surface = dark ? "#26231f" : "#ffffff";
  const ink = dark ? "#f6f2ea" : "#121110";
  const headline = w.headline;
  const monthMax = Math.max(1, ...w.calendar.months);
  const streak = w.calendar.longestStreak?.days ?? 0;
  const bestMonth = w.calendar.busiestMonth;
  const bestDay = w.time.sampleSize >= 20 ? w.time.peakWeekday : w.calendar.peakWeekday;
  const langs = w.languages.slice(0, 4);
  const heroText = readableOn(c.accent);
  // A streak dot must stand out on its tile: the card colour, unless that's the tile's own shade.
  const dot = dark || c.bg === CARD_COLORS.sun.bg ? c.accent : c.bg;
  // The whole year as squares, stronger when busier.
  const days = w.calendar.days;
  const dayMax = Math.max(1, ...days.map((d) => d.count));

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: c.bg,
        color: c.fg,
        padding: 56,
        fontFamily: "Text",
        gap: 18,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24, marginBottom: 6 }}>
        <img src={avatarAt(w.user.avatarUrl, 240)} width={112} height={112} style={{ borderRadius: 28 }} alt="" />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ ...DISPLAY, fontSize: 92, lineHeight: 0.9 }}>{`My ${w.year}`}</div>
          <div
            style={{ ...MONO, fontSize: 26, opacity: 0.85, marginTop: 6 }}
          >{`@${w.user.login}${w.organization ? ` · ${w.organization}` : ""}`}</div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 18 }}>
        <Tile label={headline.label} bg={c.accent} fg={heroText} grow={1.5} height={300}>
          <div style={{ ...DISPLAY, fontSize: 124, lineHeight: 0.9 }}>{fmt(headline.value)}</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 64, marginTop: 14 }}>
            {w.calendar.months.map((m, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  flexGrow: 1,
                  height: `${Math.max(8, (m / monthMax) * 100)}%`,
                  borderRadius: 6,
                  background: i === bestMonth ? heroText : mix(heroText, c.accent, 0.35),
                }}
              />
            ))}
          </div>
        </Tile>
        <Tile label="Streak" bg={surface} fg={ink} height={300}>
          <div style={{ ...DISPLAY, fontSize: 124, lineHeight: 0.9 }}>{fmt(streak)}</div>
          <div style={{ fontSize: 26, marginTop: 4 }}>days in a row</div>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            {Array.from({ length: 7 }, (_, i) => (
              <div
                key={i}
                style={{ display: "flex", width: 26, height: 26, borderRadius: 7, background: i < Math.min(7, streak) ? dot : `${ink}22` }}
              />
            ))}
          </div>
        </Tile>
      </div>

      <div style={{ display: "flex", gap: 18 }}>
        <Tile label="Best month" bg={surface} fg={ink} height={170}>
          <div style={{ ...DISPLAY, fontSize: 64, lineHeight: 1 }}>{bestMonth === null ? "–" : MONTHS[bestMonth]}</div>
        </Tile>
        <Tile label="Best day" bg={surface} fg={ink} height={170}>
          <div style={{ ...DISPLAY, fontSize: 64, lineHeight: 1 }}>{bestDay === null ? "–" : WEEKDAYS[bestDay].slice(0, 3)}</div>
        </Tile>
        <Tile label="Power hour" bg={dark ? "#3a2a22" : "#121110"} fg="#f6f2ea" height={170}>
          <div style={{ ...DISPLAY, fontSize: 64, lineHeight: 1, color: c.accent === "#ffd84a" ? c.accent : "#ffd84a" }}>
            {w.time.sampleSize >= 20 ? clock(w.time.peakHour) : "–"}
          </div>
        </Tile>
      </div>

      {langs.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", background: surface, color: ink, borderRadius: 32, padding: 28, gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <div style={{ ...MONO, display: "flex", fontSize: 20, letterSpacing: 2, opacity: 0.75 }}>LANGUAGES</div>
            <div style={{ ...DISPLAY, display: "flex", fontSize: 40 }}>{langs[0].name}</div>
          </div>
          <div style={{ display: "flex", height: 22, borderRadius: 11, overflow: "hidden" }}>
            {langs.map((l) => (
              <div key={l.name} style={{ display: "flex", width: `${Math.max(2, l.share * 100)}%`, background: l.color ?? ink }} />
            ))}
          </div>
          <div style={{ display: "flex", gap: 22, fontSize: 22 }}>
            {langs.map((l) => (
              <div key={l.name} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div style={{ display: "flex", width: 14, height: 14, borderRadius: 4, background: l.color ?? ink }} />
                {`${l.name} ${Math.round(l.share * 100)}%`}
              </div>
            ))}
          </div>
        </div>
      )}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          border: `3px solid ${c.fg}`,
          borderRadius: 32,
          padding: "22px 28px",
        }}
      >
        <div style={{ ...MONO, display: "flex", fontSize: 20, letterSpacing: 2 }}>I WAS</div>
        <div style={{ ...DISPLAY, display: "flex", fontSize: 54 }}>{w.nickname.title}</div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 3, marginTop: 4 }}>
        {days.map((d) => (
          <div
            key={d.date}
            style={{
              display: "flex",
              width: 13,
              height: 13,
              borderRadius: 3,
              background: mix(c.fg, c.bg, d.count ? 0.25 + (d.count / dayMax) * 0.75 : 0.1),
            }}
          />
        ))}
      </div>
      <Footer w={w} rule={`2px solid ${c.fg}55`} mono />
    </div>
  );
}

// ---------------------------------------------------------------- terminal

const LINE_WIDTH = 34;
const TERMINAL_BG = "#0c0d10";

/** "commits ........... 2,840": label and value padded to one width, like CLI output. */
function leader(label: string, value: string): string {
  const dots = Math.max(3, LINE_WIDTH - label.length - value.length - 2);
  return `${label} ${".".repeat(dots)} ${value}`;
}

/** A CLI-style progress bar drawn as shapes: crisp, and no font lookups for block glyphs. */
function Bar({ share, color, track }: { share: number; color: string; track: string }) {
  const cells = 14;
  const filled = Math.round(share * cells);
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {Array.from({ length: cells }, (_, i) => (
        <div key={i} style={{ display: "flex", width: 14, height: 28, background: i < filled ? color : mix(color, track, 0.18) }} />
      ))}
    </div>
  );
}

function Terminal({ w, c }: { w: Wrap; c: CardColor }) {
  const stats = summaryStats(w, 7);
  const langs = w.languages.slice(0, 3);
  const green = "#3ddc84";
  const dim = "#8b8f98";
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: c.bg,
        color: c.fg,
        padding: 64,
        fontFamily: "Text",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          background: TERMINAL_BG,
          // Rounded without overflow:hidden: clipping the whole window made this card ~15x slower to draw.
          borderRadius: 28,
          boxShadow: "18px 18px 0 rgba(0,0,0,.35)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "22px 28px",
            background: "#1a1c21",
            borderRadius: "28px 28px 0 0",
          }}
        >
          {["#ff5f56", "#ffbd2e", "#27c93f"].map((dot) => (
            <div key={dot} style={{ display: "flex", width: 22, height: 22, borderRadius: 22, background: dot }} />
          ))}
          <div style={{ ...MONO, display: "flex", marginLeft: 18, fontSize: 24, color: dim }}>{`~/${w.user.login} - git wrap`}</div>
        </div>

        <div
          style={{
            ...MONO,
            display: "flex",
            flexDirection: "column",
            padding: "30px 44px",
            fontSize: 31,
            lineHeight: 1.42,
            color: "#e6e6e6",
            flexGrow: 1,
          }}
        >
          <div style={{ display: "flex" }}>
            <span style={{ color: green }}>$</span>
            <span style={{ marginLeft: 16 }}>{`git wrap @${w.user.login} --year ${w.year}`}</span>
          </div>
          <div style={{ display: "flex", color: dim, fontSize: 26, marginBottom: 18 }}>
            {`reading ${w.repositories.length} ${w.repositories.length === 1 ? "repository" : "repositories"}${w.organization ? ` in ${w.organization}` : ""}...`}
          </div>
          {stats.map((s) => (
            <div key={s.label} style={{ display: "flex", whiteSpace: "pre" }}>
              {leader(s.label, s.value)}
            </div>
          ))}
          {langs.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 22 }}>
              <div style={{ display: "flex", color: dim, fontSize: 26 }}>languages</div>
              {langs.map((l) => (
                <div key={l.name} style={{ display: "flex", alignItems: "center", fontSize: 30, height: 48 }}>
                  <div style={{ display: "flex", width: 250 }}>{l.name.slice(0, 12)}</div>
                  <Bar share={l.share} color={l.color ?? c.accent} track={TERMINAL_BG} />
                  <div style={{ display: "flex", marginLeft: 18, color: dim }}>{`${Math.round(l.share * 100)}%`}</div>
                </div>
              ))}
            </div>
          )}
          <Heatmap w={w} dim={dim} />
          <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", paddingTop: 18 }}>
            <div style={{ display: "flex", color: dim, fontSize: 24 }}>nickname</div>
            <div style={{ display: "flex", alignItems: "center", fontWeight: 700, fontSize: 52, color: green }}>
              {`> ${w.nickname.title}`}
              <div style={{ display: "flex", width: 26, height: 52, marginLeft: 14, background: green }} />
            </div>
          </div>
        </div>
      </div>
      <Footer w={w} rule={`2px solid ${c.fg}55`} mono />
    </div>
  );
}

/** The last 26 weeks as GitHub's green squares, week by week. */
function Heatmap({ w, dim }: { w: Wrap; dim: string }) {
  const days = w.calendar.days.slice(-182);
  const max = Math.max(1, ...days.map((d) => d.count));
  const shades = ["#1b1f24", "#0e4429", "#006d32", "#26a641", "#39d353"];
  const weeks: (typeof days)[] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return (
    <div style={{ display: "flex", flexDirection: "column", marginTop: 16, gap: 8 }}>
      <div style={{ display: "flex", color: dim, fontSize: 24 }}>contributions, last 26 weeks</div>
      <div style={{ display: "flex", gap: 4 }}>
        {weeks.map((week, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {week.map((d) => (
              <div
                key={d.date}
                style={{
                  display: "flex",
                  width: 18,
                  height: 18,
                  borderRadius: 4,
                  background: shades[d.count === 0 ? 0 : Math.min(4, 1 + Math.floor((d.count / max) * 3.99))],
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
