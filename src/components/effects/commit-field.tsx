"use client";

import { useEffect, useRef } from "react";

const CELL = 16;
const GAP = 5;
const PITCH = CELL + GAP;
const HOVER_RADIUS = 170;
const RIPPLE_SPEED = 0.55; // px per ms
const RIPPLE_LIFE = 1600; // ms
const SPARKS_PER_SECOND = 7;

/**
 * A living contribution graph: a field of commit squares that brighten under
 * the cursor, ripple where you click, and light up on their own now and then
 * like pushes landing. Canvas-drawn, sized to its parent, DPR-aware, paused
 * when off-screen, and a still image under prefers-reduced-motion.
 */
export function CommitField({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let base = new Float32Array(0); // resting "contribution level", 0-1
    let spark = new Float32Array(0); // decaying glow from random pushes
    const pointer = { x: -1e4, y: -1e4 };
    const ripples: { x: number; y: number; start: number }[] = [];
    let frame = 0;
    let visible = true;
    let last = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / PITCH) + 1;
      rows = Math.ceil(height / PITCH) + 1;
      base = new Float32Array(cols * rows);
      spark = new Float32Array(cols * rows);
      // Weighted like a real graph: mostly empty, some light, a few busy days.
      for (let i = 0; i < base.length; i++) {
        const r = Math.random();
        base[i] = r < 0.55 ? 0 : r < 0.8 ? 0.25 : r < 0.93 ? 0.5 : r < 0.985 ? 0.75 : 1;
      }
      draw(performance.now());
    };

    const draw = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const dark = darkQuery.matches;
      const ink = dark ? "243,238,230" : "18,17,16";
      const hot = "255,74,28";

      ctx.clearRect(0, 0, width, height);

      if (!reduceMotion) {
        const sparks = (SPARKS_PER_SECOND * dt) / 1000;
        for (let n = 0; n < sparks || Math.random() < sparks - n; n++) spark[Math.floor(Math.random() * spark.length)] = 1;
        const decay = Math.pow(0.5, dt / 450);
        for (let i = 0; i < spark.length; i++) spark[i] *= decay;
      }
      while (ripples.length && now - ripples[0].start > RIPPLE_LIFE) ripples.shift();

      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const i = row * cols + col;
          const x = col * PITCH;
          const y = row * PITCH;
          const cx = x + CELL / 2;
          const cy = y + CELL / 2;

          const d = Math.hypot(cx - pointer.x, cy - pointer.y);
          let heat = d < HOVER_RADIUS ? (1 - d / HOVER_RADIUS) ** 2 : 0;
          for (const r of ripples) {
            const age = now - r.start;
            const radius = age * RIPPLE_SPEED;
            const band = Math.abs(Math.hypot(cx - r.x, cy - r.y) - radius);
            if (band < 40) heat += (1 - band / 40) * (1 - age / RIPPLE_LIFE);
          }
          heat = Math.min(1, heat + spark[i] * 0.85);

          const restAlpha = 0.05 + base[i] * 0.13;
          ctx.fillStyle = `rgba(${ink},${restAlpha})`;
          ctx.beginPath();
          ctx.roundRect(x, y, CELL, CELL, 4);
          ctx.fill();
          if (heat > 0.02) {
            ctx.fillStyle = `rgba(${hot},${heat * (0.35 + base[i] * 0.65)})`;
            ctx.fill();
          }
        }
      }
    };

    const loop = (now: number) => {
      draw(now);
      frame = visible ? requestAnimationFrame(loop) : 0;
    };
    const start = () => {
      if (!reduceMotion && !frame) frame = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    };
    const onLeave = () => {
      pointer.x = pointer.y = -1e4;
    };
    const onDown = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (e.clientY < rect.top || e.clientY > rect.bottom) return;
      ripples.push({ x: e.clientX - rect.left, y: e.clientY - rect.top, start: performance.now() });
    };

    const resizer = new ResizeObserver(resize);
    resizer.observe(canvas);
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
    });
    watcher.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    darkQuery.addEventListener("change", resize);
    start();

    return () => {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      watcher.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerleave", onLeave);
      darkQuery.removeEventListener("change", resize);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none block h-full w-full ${className}`} />;
}
