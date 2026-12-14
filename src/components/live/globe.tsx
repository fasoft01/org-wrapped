"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Flag, Persona } from "./persona";

/** A place with people in it, drawn as a stack of avatars. */
export interface GlobePin {
  key: string;
  lat: number;
  lon: number;
  visitors: string[];
  people: number;
  wraps: number;
  title: string;
  country: string | null;
  countryName: string | null;
}

export interface GlobePing {
  id: string;
  lat: number;
  lon: number;
}

interface Props {
  pins: GlobePin[];
  /** ISO code → people, for lighting up countries and the hover card. */
  countries: Record<string, number>;
  /** New activity: a ring ripples out from each one once. */
  pings?: GlobePing[];
  /** Where the globe first faces. */
  initial?: { lat: number; lon: number };
  /** Zoom buttons, the hint line and Ctrl/⌘-scroll zoom. */
  controls?: boolean;
  /** Smaller pins for the landing page. */
  compact?: boolean;
  className?: string;
}

// ------------------------------------------------------------------ land data

interface Land {
  count: number;
  lat: Float32Array;
  lon: Float32Array;
  sinLat: Float32Array;
  cosLat: Float32Array;
  country: Int16Array;
  countries: [string, string][];
  spacing: number;
  /** 1°×1° cell → dot indexes, for finding the country under the pointer. */
  cells: Map<number, number[]>;
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const cellKey = (lat: number, lon: number) => (Math.round(lat) + 90) * 361 + (Math.round(lon) + 180);

let landPromise: Promise<Land> | null = null;
function loadLand(): Promise<Land> {
  landPromise ??= fetch("/globe/land.json")
    .then((r) => {
      if (!r.ok) throw new Error(`land.json ${r.status}`);
      return r.json() as Promise<{ spacing: number; countries: [string, string][]; dots: number[] }>;
    })
    .then(({ spacing, countries, dots }) => {
      const count = dots.length / 3;
      const land: Land = {
        count,
        lat: new Float32Array(count),
        lon: new Float32Array(count),
        sinLat: new Float32Array(count),
        cosLat: new Float32Array(count),
        country: new Int16Array(count),
        countries,
        spacing,
        cells: new Map(),
      };
      for (let i = 0; i < count; i++) {
        const lat = dots[i * 3] / 10;
        const lon = dots[i * 3 + 1] / 10;
        land.lat[i] = lat * D2R;
        land.lon[i] = lon * D2R;
        land.sinLat[i] = Math.sin(lat * D2R);
        land.cosLat[i] = Math.cos(lat * D2R);
        land.country[i] = dots[i * 3 + 2];
        const key = cellKey(lat, lon);
        const cell = land.cells.get(key);
        if (cell) cell.push(i);
        else land.cells.set(key, [i]);
      }
      return land;
    })
    .catch((error) => {
      landPromise = null;
      throw error;
    });
  return landPromise;
}

// ------------------------------------------------------------------ geometry

interface View {
  lon: number;
  lat: number;
  zoom: number;
}

/** Orthographic projection: screen offset from the centre (in radii) and depth (z > 0 faces us). */
function project(view: View, latDeg: number, lonDeg: number) {
  const phi = latDeg * D2R;
  const dl = (lonDeg - view.lon) * D2R;
  const p0 = view.lat * D2R;
  const cosPhi = Math.cos(phi);
  return {
    x: cosPhi * Math.sin(dl),
    y: Math.cos(p0) * Math.sin(phi) - Math.sin(p0) * cosPhi * Math.cos(dl),
    z: Math.sin(p0) * Math.sin(phi) + Math.cos(p0) * cosPhi * Math.cos(dl),
  };
}

/** The point under a screen offset (in radii), or null off the globe. */
function unproject(view: View, x: number, y: number): { lat: number; lon: number } | null {
  const rho = Math.hypot(x, y);
  if (rho > 1) return null;
  if (rho < 1e-9) return { lat: view.lat, lon: view.lon };
  const c = Math.asin(rho);
  const p0 = view.lat * D2R;
  const lat = Math.asin(Math.cos(c) * Math.sin(p0) + (y * Math.sin(c) * Math.cos(p0)) / rho) * R2D;
  const lon = view.lon + Math.atan2(x * Math.sin(c), rho * Math.cos(c) * Math.cos(p0) - y * Math.sin(c) * Math.sin(p0)) * R2D;
  return { lat, lon: wrapLon(lon) };
}

const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Great-circle distance in degrees. */
function arc(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const s = Math.sin(a.lat * D2R) * Math.sin(b.lat * D2R) + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.cos((a.lon - b.lon) * D2R);
  return Math.acos(clamp(s, -1, 1)) * R2D;
}

interface Cluster extends GlobePin {
  places: GlobePin[];
}

/** Pins closer than `radius` degrees share one marker, led by the busiest place. */
function clusterPins(pins: GlobePin[], radius: number): Cluster[] {
  const clusters: Cluster[] = [];
  for (const pin of [...pins].sort((a, b) => b.people - a.people)) {
    const home = clusters.find((c) => arc(c, pin) < radius);
    if (!home) {
      clusters.push({ ...pin, visitors: [...pin.visitors], places: [pin] });
      continue;
    }
    home.places.push(pin);
    home.people += pin.people;
    home.wraps += pin.wraps;
    for (const v of pin.visitors) if (home.visitors.length < 6) home.visitors.push(v);
  }
  return clusters;
}

// ------------------------------------------------------------------ component

const MIN_ZOOM = 0.8;
const MAX_ZOOM = 3.4;
const SPIN_DEG_PER_MS = 0.0045;
const IDLE_BEFORE_SPIN_MS = 2600;
const PING_MS = 2600;

type Hover = { kind: "country"; x: number; y: number; code: string; name: string } | { kind: "pin"; x: number; y: number; pin: Cluster };

export function Globe({ pins, countries, pings = [], initial, controls = false, compact = false, className = "" }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [land, setLand] = useState<Land | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoomBucket, setZoomBucket] = useState(1);
  const [hover, setHover] = useState<Hover | null>(null);
  const [hint, setHint] = useState(false);

  const start = initial ?? { lat: 12, lon: 20 };
  const view = useRef<View>({ lat: start.lat, lon: start.lon, zoom: 1 });
  const motion = useRef({ vlon: 0, vlat: 0, lastInteract: 0, dragging: false });
  const tween = useRef<{ from: View; to: View; start: number; ms: number } | null>(null);
  const hoverCountry = useRef(-1);
  const markerEls = useRef(new Map<string, HTMLElement>());
  const livePings = useRef<{ id: string; lat: number; lon: number; start: number }[]>([]);
  const seenPings = useRef(new Set<string>());

  useEffect(() => {
    let alive = true;
    loadLand().then(
      (l) => alive && setLand(l),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, []);

  // Pins merge as you zoom out and split as you zoom in.
  const clusters = useMemo(() => clusterPins(pins, (compact ? 7 : 5) / zoomBucket), [pins, zoomBucket, compact]);
  const clustersRef = useRef(clusters);
  useEffect(() => {
    clustersRef.current = clusters;
  }, [clusters]);

  // Each new ping ripples once; the first batch is history, not news.
  const primed = useRef(false);
  useEffect(() => {
    const now = performance.now();
    for (const p of pings) {
      if (seenPings.current.has(p.id)) continue;
      seenPings.current.add(p.id);
      if (primed.current) livePings.current.push({ ...p, start: now + livePings.current.length * 350 });
    }
    primed.current = true;
  }, [pings]);

  const activeIndex = useMemo(() => {
    if (!land) return new Uint8Array(0);
    const active = new Uint8Array(land.countries.length);
    land.countries.forEach(([code], i) => {
      if (countries[code]) active[i] = 1;
    });
    return active;
  }, [land, countries]);
  const activeRef = useRef(activeIndex);
  useEffect(() => {
    activeRef.current = activeIndex;
  }, [activeIndex]);

  const animateTo = useCallback((to: Partial<View>, ms = 1100) => {
    const from = { ...view.current };
    // Turn the short way round.
    const lon = to.lon === undefined ? from.lon : from.lon + wrapLon(to.lon - from.lon);
    tween.current = {
      from,
      to: { lon, lat: to.lat ?? from.lat, zoom: clamp(to.zoom ?? from.zoom, MIN_ZOOM, MAX_ZOOM) },
      start: performance.now(),
      ms,
    };
    motion.current.vlon = 0;
    motion.current.vlat = 0;
    motion.current.lastInteract = performance.now();
  }, []);

  // ---------------------------------------------------------------- render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || !land) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    io.observe(wrap);

    const ALPHA = [0.16, 0.26, 0.4, 0.58];
    const ACTIVE_ALPHA = [0.5, 0.7, 0.88, 1];
    let raf = 0;
    let last = performance.now();
    let bucketShown = 1;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(64, now - last);
      last = now;
      if (!visible || document.hidden || width === 0) return;

      const v = view.current;
      const m = motion.current;
      const tw = tween.current;
      if (tw) {
        const t = clamp((now - tw.start) / tw.ms, 0, 1);
        const e = easeInOut(t);
        v.lon = tw.from.lon + (tw.to.lon - tw.from.lon) * e;
        v.lat = tw.from.lat + (tw.to.lat - tw.from.lat) * e;
        v.zoom = tw.from.zoom + (tw.to.zoom - tw.from.zoom) * e;
        if (t >= 1) tween.current = null;
      } else if (!m.dragging) {
        if (Math.abs(m.vlon) > 0.0005 || Math.abs(m.vlat) > 0.0005) {
          v.lon += m.vlon * dt;
          v.lat = clamp(v.lat + m.vlat * dt, -75, 75);
          const decay = Math.pow(0.93, dt / 16);
          m.vlon *= decay;
          m.vlat *= decay;
        } else if (!reduced && now - m.lastInteract > IDLE_BEFORE_SPIN_MS) {
          v.lon -= SPIN_DEG_PER_MS * dt;
        }
      }
      v.lon = wrapLon(v.lon);

      const bucket = Math.round(Math.log2(v.zoom) * 3) / 3;
      if (bucket !== bucketShown) {
        bucketShown = bucket;
        setZoomBucket(Math.pow(2, bucket));
      }

      // ---- paint
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const R = (Math.min(width, height) / 2) * 0.84 * v.zoom;
      const cx = width / 2;
      const cy = height / 2;

      // Atmosphere.
      const glow = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.32);
      glow.addColorStop(0, "rgba(255, 74, 28, 0.32)");
      glow.addColorStop(0.35, "rgba(255, 74, 28, 0.10)");
      glow.addColorStop(1, "rgba(255, 74, 28, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.32, 0, Math.PI * 2);
      ctx.fill();

      // The sphere, lit from the top left.
      const body = ctx.createRadialGradient(cx - R * 0.38, cy - R * 0.42, R * 0.05, cx, cy, R);
      body.addColorStop(0, "#24202e");
      body.addColorStop(0.65, "#15121c");
      body.addColorStop(1, "#0b0a10");
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Graticule.
      ctx.strokeStyle = "rgba(243, 238, 230, 0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const line = (points: [number, number][]) => {
        let pen = false;
        for (const [lat, lon] of points) {
          const p = project(v, lat, lon);
          if (p.z <= 0) {
            pen = false;
            continue;
          }
          const sx = cx + R * p.x;
          const sy = cy - R * p.y;
          if (pen) ctx.lineTo(sx, sy);
          else ctx.moveTo(sx, sy);
          pen = true;
        }
      };
      for (let lon = -180; lon < 180; lon += 30) line(Array.from({ length: 46 }, (_, i) => [-90 + i * 4, lon]));
      for (let lat = -60; lat <= 60; lat += 30) line(Array.from({ length: 91 }, (_, i) => [lat, -180 + i * 4]));
      ctx.stroke();

      // Land, as dots: three colours (land, active, hovered) × four depths.
      const paths = Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => new Path2D()));
      const lam0 = v.lon * D2R;
      const sinP0 = Math.sin(v.lat * D2R);
      const cosP0 = Math.cos(v.lat * D2R);
      const base = R * land.spacing * D2R * 0.3;
      const active = activeRef.current;
      const hovered = hoverCountry.current;
      for (let i = 0; i < land.count; i++) {
        const dl = land.lon[i] - lam0;
        const cosDl = Math.cos(dl);
        const z = sinP0 * land.sinLat[i] + cosP0 * land.cosLat[i] * cosDl;
        if (z <= 0.03) continue;
        const x = land.cosLat[i] * Math.sin(dl);
        const y = cosP0 * land.sinLat[i] - sinP0 * land.cosLat[i] * cosDl;
        const c = land.country[i];
        const group = c === hovered ? 2 : active[c] ? 1 : 0;
        const r = base * (0.55 + 0.45 * z) * (group ? 1.15 : 1);
        const sx = cx + R * x;
        const sy = cy - R * y;
        const path = paths[group][Math.min(3, Math.floor(z * 4))];
        path.moveTo(sx + r, sy);
        path.arc(sx, sy, r, 0, Math.PI * 2);
      }
      for (let d = 0; d < 4; d++) {
        ctx.fillStyle = `rgba(243, 238, 230, ${ALPHA[d]})`;
        ctx.fill(paths[0][d]);
      }
      ctx.save();
      ctx.shadowColor = "rgba(255, 106, 61, 0.9)";
      ctx.shadowBlur = 6;
      for (let d = 0; d < 4; d++) {
        ctx.fillStyle = `rgba(255, 106, 61, ${ACTIVE_ALPHA[d]})`;
        ctx.fill(paths[1][d]);
      }
      ctx.shadowColor = "rgba(255, 216, 74, 0.9)";
      for (let d = 0; d < 4; d++) {
        ctx.fillStyle = `rgba(255, 216, 74, ${ACTIVE_ALPHA[d]})`;
        ctx.fill(paths[2][d]);
      }
      ctx.restore();

      // Limb: a soft shadow on the edge and a thin lit rim.
      const limb = ctx.createRadialGradient(cx, cy, R * 0.7, cx, cy, R);
      limb.addColorStop(0, "rgba(11, 10, 16, 0)");
      limb.addColorStop(1, "rgba(11, 10, 16, 0.55)");
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 106, 61, 0.45)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Pings: rings rippling out from new activity.
      livePings.current = livePings.current.filter((p) => now - p.start < PING_MS);
      for (const p of livePings.current) {
        const age = now - p.start;
        if (age < 0) continue;
        const pos = project(v, p.lat, p.lon);
        if (pos.z <= 0.05) continue;
        const sx = cx + R * pos.x;
        const sy = cy - R * pos.y;
        for (const offset of [0, 0.3]) {
          const t = age / PING_MS - offset;
          if (t <= 0 || t >= 1) continue;
          ctx.strokeStyle = `rgba(255, 216, 74, ${(1 - t) * 0.9})`;
          ctx.lineWidth = 2 * (1 - t) + 0.5;
          ctx.beginPath();
          ctx.arc(sx, sy, 4 + t * 34 * Math.sqrt(v.zoom), 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Pins: HTML over the canvas, moved here every frame without React.
      for (const c of clustersRef.current) {
        const el = markerEls.current.get(c.key);
        if (!el) continue;
        const pos = project(v, c.lat, c.lon);
        if (pos.z < 0.12) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }
        const sx = cx + R * pos.x;
        const sy = cy - R * pos.y;
        el.style.opacity = String(clamp((pos.z - 0.12) * 5, 0, 1));
        el.style.pointerEvents = "auto";
        el.style.zIndex = String(Math.round(pos.z * 100));
        el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%) scale(${0.72 + 0.28 * pos.z})`;
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      io.disconnect();
    };
  }, [land]);

  // ---------------------------------------------------------------- input
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchFrom = useRef<{ distance: number; zoom: number } | null>(null);

  const radius = () => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return { rect, R: (Math.min(rect.width, rect.height) / 2) * 0.84 * view.current.zoom };
  };

  const countryAt = (clientX: number, clientY: number): number => {
    if (!land) return -1;
    const { rect, R } = radius();
    const point = unproject(view.current, (clientX - rect.left - rect.width / 2) / R, -(clientY - rect.top - rect.height / 2) / R);
    if (!point) return -1;
    let best = -1;
    let bestDistance = land.spacing * 1.2;
    for (let dLat = -1; dLat <= 1; dLat++) {
      for (let dLon = -1; dLon <= 1; dLon++) {
        for (const i of land.cells.get(cellKey(point.lat + dLat, wrapLon(point.lon + dLon))) ?? []) {
          const d = arc(point, { lat: land.lat[i] * R2D, lon: land.lon[i] * R2D });
          if (d < bestDistance) {
            bestDistance = d;
            best = land.country[i];
          }
        }
      }
    }
    return best;
  };

  const onPointerDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-pin]")) return;
    wrapRef.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    motion.current.dragging = true;
    motion.current.vlon = 0;
    motion.current.vlat = 0;
    motion.current.lastInteract = performance.now();
    tween.current = null;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchFrom.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.current.zoom };
    }
    setHover(null);
    hoverCountry.current = -1;
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const previous = pointers.current.get(e.pointerId);
    if (!previous) {
      // Hovering: which country is under the pointer?
      if (e.pointerType !== "mouse" || (e.target as HTMLElement).closest("[data-pin]")) return;
      const index = countryAt(e.clientX, e.clientY);
      hoverCountry.current = index;
      if (index < 0 || !land) {
        setHover((h) => (h?.kind === "country" ? null : h));
        return;
      }
      const rect = wrapRef.current!.getBoundingClientRect();
      const [code, name] = land.countries[index];
      setHover({ kind: "country", x: e.clientX - rect.left, y: e.clientY - rect.top, code, name });
      return;
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = performance.now();
    if (pointers.current.size === 2 && pinchFrom.current) {
      const [a, b] = [...pointers.current.values()];
      view.current.zoom = clamp(
        (pinchFrom.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinchFrom.current.distance,
        MIN_ZOOM,
        MAX_ZOOM,
      );
      return;
    }
    const { R } = radius();
    const dt = Math.max(1, now - motion.current.lastInteract);
    const dLon = -((e.clientX - previous.x) / R) * R2D;
    const dLat = ((e.clientY - previous.y) / R) * R2D;
    view.current.lon = wrapLon(view.current.lon + dLon);
    view.current.lat = clamp(view.current.lat + dLat, -75, 75);
    motion.current.vlon = dLon / dt;
    motion.current.vlat = dLat / dt;
    motion.current.lastInteract = now;
  };

  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchFrom.current = null;
    if (pointers.current.size === 0) {
      motion.current.dragging = false;
      // A flick keeps turning; a pause before letting go doesn't.
      if (performance.now() - motion.current.lastInteract > 80) {
        motion.current.vlon = 0;
        motion.current.vlat = 0;
      }
      motion.current.lastInteract = performance.now();
    }
  };

  const onPointerLeave = () => {
    if (pointers.current.size) return;
    hoverCountry.current = -1;
    setHover((h) => (h?.kind === "country" ? null : h));
  };

  // Ctrl/⌘ + scroll zooms; a plain scroll keeps scrolling the page.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || !controls) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) {
        setHint(true);
        clearTimeout(timer);
        timer = setTimeout(() => setHint(false), 1400);
        return;
      }
      e.preventDefault();
      tween.current = null;
      view.current.zoom = clamp(view.current.zoom * Math.exp(-e.deltaY * 0.0018), MIN_ZOOM, MAX_ZOOM);
      motion.current.lastInteract = performance.now();
    };
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      wrap.removeEventListener("wheel", onWheel);
      clearTimeout(timer);
    };
  }, [controls]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    const step = 12 / view.current.zoom;
    const v = view.current;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => animateTo({ lon: v.lon - step }, 350),
      ArrowRight: () => animateTo({ lon: v.lon + step }, 350),
      ArrowUp: () => animateTo({ lat: clamp(v.lat + step, -75, 75) }, 350),
      ArrowDown: () => animateTo({ lat: clamp(v.lat - step, -75, 75) }, 350),
      "+": () => animateTo({ zoom: v.zoom * 1.35 }, 350),
      "=": () => animateTo({ zoom: v.zoom * 1.35 }, 350),
      "-": () => animateTo({ zoom: v.zoom / 1.35 }, 350),
      "0": () => animateTo({ ...start, zoom: 1 }),
    };
    const action = keys[e.key];
    if (action) {
      e.preventDefault();
      action();
    }
  };

  function zoomIn() {
    animateTo({ zoom: view.current.zoom * 1.4 }, 450);
  }
  function zoomOut() {
    animateTo({ zoom: view.current.zoom / 1.4 }, 450);
  }
  function resetView() {
    animateTo({ ...start, zoom: 1 });
  }

  const focusPin = (c: Cluster) => animateTo({ lat: clamp(c.lat, -60, 60), lon: c.lon, zoom: Math.max(view.current.zoom, 1.7) });

  const size = compact ? 26 : 34;
  const hovered = hover?.kind === "country" ? countries[hover.code] : 0;

  return (
    <div
      ref={wrapRef}
      className={`absolute inset-0 isolate cursor-grab touch-none overflow-hidden outline-none select-none focus-visible:ring-2 focus-visible:ring-vermilion/60 active:cursor-grabbing ${className}`}
      tabIndex={0}
      role="application"
      aria-roledescription="globe"
      aria-label="Globe of where people are unwrapping right now. Drag to spin, arrow keys to turn, plus and minus to zoom."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerLeave}
      onKeyDown={onKeyDown}
    >
      <canvas ref={canvasRef} className="absolute inset-0" />

      {!land && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="aspect-square w-[62%] animate-pulse rounded-full bg-[radial-gradient(circle_at_35%_30%,#24202e,#0b0a10_70%)] shadow-[0_0_80px_rgba(255,74,28,0.25)]" />
          {failed && <p className="absolute text-sm text-paper/60">The map didn&apos;t load. Refresh to try again.</p>}
        </div>
      )}

      {land &&
        clusters.map((c) => {
          const shown = c.visitors.slice(0, compact ? 2 : 3);
          const more = c.people - shown.length;
          return (
            <button
              key={c.key}
              type="button"
              data-pin
              ref={(el) => {
                if (el) markerEls.current.set(c.key, el);
                else markerEls.current.delete(c.key);
              }}
              onClick={() => focusPin(c)}
              onPointerEnter={(e) => {
                const rect = wrapRef.current!.getBoundingClientRect();
                setHover({ kind: "pin", x: e.clientX - rect.left, y: e.clientY - rect.top, pin: c });
              }}
              onPointerLeave={() => setHover((h) => (h?.kind === "pin" ? null : h))}
              className="group absolute top-0 left-0 opacity-0 transition-[filter] will-change-transform hover:brightness-110"
              aria-label={`${c.people} ${c.people === 1 ? "person" : "people"} in ${c.places.map((p) => p.title).join(", ")}`}
            >
              <span className="relative flex items-center">
                <span className="absolute -inset-1.5 animate-ping rounded-full bg-vermilion/25 [animation-duration:2.4s]" />
                {shown.map((seed, i) => (
                  <span
                    key={seed}
                    className="relative block overflow-hidden rounded-full shadow-[0_4px_14px_rgba(0,0,0,0.55)] ring-2 ring-vermilion"
                    style={{ width: size, height: size, marginLeft: i ? -size * 0.38 : 0, zIndex: 3 - i }}
                  >
                    <Persona seed={seed} size={size} />
                  </span>
                ))}
                {more > 0 && (
                  <span
                    className="relative -ml-2 grid min-w-7 place-items-center rounded-full bg-sun px-1.5 text-[11px] leading-6 font-bold text-ink shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
                    style={{ zIndex: 4 }}
                  >
                    +{more}
                  </span>
                )}
              </span>
            </button>
          );
        })}

      {hover && (
        <div
          className="pointer-events-none absolute z-[200] w-max max-w-64 rounded-xl border border-white/10 bg-[#16131d]/95 px-3 py-2 text-sm text-paper shadow-2xl backdrop-blur"
          style={{ left: hover.x, top: hover.y, transform: "translate(-50%, calc(-100% - 14px))" }}
        >
          {hover.kind === "country" ? (
            <div className="flex items-center gap-2">
              <Flag code={hover.code} />
              <span className="font-semibold">{hover.name}</span>
              <span className="text-paper/60">{hovered ? `${hovered} ${hovered === 1 ? "person" : "people"}` : "no one yet"}</span>
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Flag code={hover.pin.country} />
                {hover.pin.places
                  .slice(0, 3)
                  .map((p) => p.title)
                  .join(", ")}
                {hover.pin.places.length > 3 && ` +${hover.pin.places.length - 3}`}
              </div>
              <div className="mt-0.5 text-paper/60">
                {hover.pin.people} {hover.pin.people === 1 ? "person" : "people"} · {hover.pin.wraps}{" "}
                {hover.pin.wraps === 1 ? "wrap" : "wraps"}
              </div>
            </div>
          )}
        </div>
      )}

      {controls && (
        <>
          <div className="absolute right-4 bottom-4 z-[150] flex flex-col gap-2">
            <ControlButton label="Zoom in" onClick={zoomIn}>
              +
            </ControlButton>
            <ControlButton label="Zoom out" onClick={zoomOut}>
              −
            </ControlButton>
            <ControlButton label="Reset view" onClick={resetView}>
              ↻
            </ControlButton>
          </div>
          <p
            className={`pointer-events-none absolute inset-x-0 bottom-4 z-[150] text-center font-mono text-[11px] tracking-[0.2em] uppercase transition-colors ${
              hint ? "text-sun" : "text-paper/40"
            }`}
          >
            Drag to spin · <span className="pointer-coarse:hidden">{hint ? "hold ⌘/Ctrl to zoom" : "⌘/Ctrl + scroll to zoom"}</span>
            <span className="hidden pointer-coarse:inline">pinch to zoom</span>
          </p>
        </>
      )}
    </div>
  );
}

function ControlButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      data-pin
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-11 place-items-center rounded-full border border-white/15 bg-[#16131d]/80 text-xl text-paper backdrop-blur transition hover:border-vermilion hover:text-vermilion"
    >
      {children}
    </button>
  );
}
