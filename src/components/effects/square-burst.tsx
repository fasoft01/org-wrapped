"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#ff4a1c", "#ffd84a", "#1f3cff", "#ff5c8a", "#f6f2ea"];
const PIECES = 140;
const DURATION = 3200;

/**
 * Confetti made of contribution squares, fired once when `active` turns true.
 * Sized to its parent; skipped entirely under prefers-reduced-motion.
 */
export function SquareBurst({ active, delay = 0 }: { active: boolean; delay?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!active || !canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const unit = rect.width / 100;
    const pieces = Array.from({ length: PIECES }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
      const speed = (0.8 + Math.random() * 1.0) * unit;
      return {
        x: rect.width / 2 + (Math.random() - 0.5) * 20 * unit,
        y: rect.height * 0.62,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 1.35,
        size: (1.6 + Math.random() * 2.2) * unit,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      };
    });

    let frame = 0;
    let startAt = 0;
    const gravity = 0.045 * unit;
    const tick = (now: number) => {
      startAt ||= now;
      const t = now - startAt;
      ctx.clearRect(0, 0, rect.width, rect.height);
      const fade = Math.min(1, Math.max(0, (DURATION - t) / 800));
      for (const p of pieces) {
        p.vy += gravity;
        p.vx *= 0.992;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.spin;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.roundRect(-p.size / 2, -p.size / 2, p.size, p.size, p.size * 0.22);
        ctx.fill();
        ctx.restore();
      }
      frame = t < DURATION ? requestAnimationFrame(tick) : 0;
    };
    const timer = setTimeout(() => (frame = requestAnimationFrame(tick)), delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      ctx.clearRect(0, 0, rect.width, rect.height);
    };
  }, [active, delay]);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 h-full w-full" />;
}
