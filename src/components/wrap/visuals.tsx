"use client";

import { useEffect, useState } from "react";
import type { CalendarDay } from "@/lib/wrap/types";

/** Counts up to `value` when `active` turns true. Respects reduced motion. */
export function useCountUp(value: number, active: boolean, durationMs = 1300): number {
  const [shown, setShown] = useState(active ? 0 : value);
  useEffect(() => {
    if (!active) return;
    // Reduced motion jumps straight to the final number on the first frame.
    const duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : durationMs;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      setShown(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, active, durationMs]);
  return shown;
}

export function CountUp({ value, active, suffix = "" }: { value: number; active: boolean; suffix?: string }) {
  const n = useCountUp(value, active);
  return (
    <span className="tabular">
      {n.toLocaleString("en")}
      {suffix}
    </span>
  );
}

/** A 24-hour dial: one spoke per hour, length by commits, the peak hour in the accent colour. */
export function HourClock({ hours, peak, accent, ink }: { hours: number[]; peak: number | null; accent: string; ink: string }) {
  const max = Math.max(1, ...hours);
  const C = 100;
  const inner = 30;
  return (
    <svg viewBox="0 0 200 200" className="w-full" role="img" aria-label="Commits by hour of day">
      <circle cx={C} cy={C} r={inner - 6} fill="none" stroke={ink} strokeOpacity="0.25" />
      {hours.map((count, h) => {
        const angle = (h / 24) * Math.PI * 2 - Math.PI / 2;
        const length = 4 + (count / max) * 58;
        const x1 = C + Math.cos(angle) * inner;
        const y1 = C + Math.sin(angle) * inner;
        const x2 = C + Math.cos(angle) * (inner + length);
        const y2 = C + Math.sin(angle) * (inner + length);
        return (
          <line
            key={h}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={h === peak ? accent : ink}
            strokeOpacity={h === peak ? 1 : 0.55}
            strokeWidth="6"
            strokeLinecap="round"
            style={{ animation: `rise .6s ${h * 0.025}s both` }}
          />
        );
      })}
      {[0, 6, 12, 18].map((h) => {
        const angle = (h / 24) * Math.PI * 2 - Math.PI / 2;
        return (
          <text
            key={h}
            x={C + Math.cos(angle) * 15}
            y={C + Math.sin(angle) * 15 + 3.5}
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill={ink}
          >
            {h}
          </text>
        );
      })}
    </svg>
  );
}

/** Seven columns, Monday first, the peak day highlighted. */
export function WeekBars({ weekdays, peak, accent, ink }: { weekdays: number[]; peak: number | null; accent: string; ink: string }) {
  const max = Math.max(1, ...weekdays);
  const labels = ["M", "T", "W", "T", "F", "S", "S"];
  return (
    <div className="grid h-full grid-cols-7 items-end gap-[2.5cqw]" role="img" aria-label="Commits by day of week">
      {weekdays.map((count, i) => (
        <div key={i} className="flex h-full flex-col items-center justify-end gap-[1.5cqw]">
          <span className="tabular text-[3.6cqw] font-semibold">{count}</span>
          <div
            className="w-full rounded-[2cqw]"
            style={{
              height: `${Math.max(3, (count / max) * 100)}%`,
              background: i === peak ? accent : ink,
              opacity: i === peak ? 1 : 0.7,
              animation: `rise .6s ${i * 0.06}s both`,
            }}
          />
          <span className="text-[3.6cqw] font-bold">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

/** The year as a contribution grid, one column per week. */
export function YearGrid({ days, ink, accent }: { days: CalendarDay[]; ink: string; accent: string }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const weeks: (CalendarDay | null)[][] = [];
  if (days.length) {
    const [y, m, d] = days[0].date.split("-").map(Number);
    const offset = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // Monday = 0
    const cells: (CalendarDay | null)[] = [...Array(offset).fill(null), ...days];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  }
  // Two half-year rows read better on a portrait card than 53 hairline columns.
  const half = Math.ceil(weeks.length / 2);
  return (
    <div className="flex w-full flex-col gap-[3cqw]" role="img" aria-label="Contributions through the year">
      {[weeks.slice(0, half), weeks.slice(half)].map((rowWeeks, r) => (
        <div key={r} className="flex w-full gap-[0.7cqw]">
          {Array.from({ length: half }, (_, w) => rowWeeks[w] ?? []).map((week, w) => (
            <div key={w} className="flex flex-1 flex-col gap-[0.7cqw]">
              {Array.from({ length: 7 }, (_, i) => {
                const day = week[i];
                const level = day ? day.count / max : 0;
                return (
                  <div
                    key={i}
                    className="aspect-square w-full rounded-[0.8cqw]"
                    title={day ? `${day.date}: ${day.count}` : undefined}
                    style={{
                      background: day && day.count > 0 ? accent : ink,
                      opacity: day ? (day.count > 0 ? 0.35 + level * 0.65 : 0.12) : 0,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function MonthBars({ months, peak, ink, accent }: { months: number[]; peak: number | null; ink: string; accent: string }) {
  const max = Math.max(1, ...months);
  const labels = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  return (
    <div className="grid h-full grid-cols-12 items-end gap-[1.4cqw]" role="img" aria-label="Contributions by month">
      {months.map((count, i) => (
        <div key={i} className="flex h-full flex-col items-center justify-end gap-[1cqw]">
          <div
            className="w-full rounded-t-[1.5cqw]"
            style={{
              height: `${Math.max(2, (count / max) * 100)}%`,
              background: i === peak ? accent : ink,
              opacity: i === peak ? 1 : 0.75,
              animation: `rise .6s ${i * 0.04}s both`,
            }}
          />
          <span className="text-[3.2cqw] font-bold">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}
