import { Soundtrack } from "@/lib/music/soundtrack";
import type { Wrap } from "@/lib/wrap/types";

/**
 * A wrap as a short vertical video (720 x 1280, the size Status and Stories show), drawn on a canvas and
 * recorded in the browser with its soundtrack: no server, nothing uploaded.
 * Scenes are plain functions of time, so the reel is the same every time.
 */

// Scenes are laid out on a 1080 x 1920 grid and drawn scaled to the output size.
const W = 1080;
const H = 1920;
const OUT_W = 720;
const OUT_H = 1280;
const FPS = 30;
/**
 * Software H.264 encoders (Chromium's MP4 path) stall and drop seconds of video when
 * pushed hard; 720p at this rate records every frame and is what Status/Stories show anyway.
 */
const BITRATE = 3_500_000;
/**
 * The reel opens on a still title card for this many frames (2.5 s): encoders (Chromium's
 * MP4 especially) can take a moment to settle, and if they do, they settle on the title.
 */
const SETTLE_FRAMES = 75;
/**
 * The closing card is held this long (1.5 s) after the story ends. Encoders,
 * on phones especially, write the last moments late: stopping on the final frame
 * cut the ending off. The hold also leaves time to read "Get yours at…".
 */
const TAIL_FRAMES = 45;

const INK = "#121110";
const PAPER = "#f6f2ea";
const VERMILION = "#ff4a1c";
const SUN = "#ffd84a";
const COBALT = "#1f3cff";
const PINK = "#ff5c8a";
const NIGHT = "#0c0b14";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

interface Fonts {
  display: string;
  text: string;
  mono: string;
}

interface Scene {
  duration: number; // seconds
  draw: (g: CanvasRenderingContext2D, t: number, p: number) => void; // t: seconds into the scene, p: 0..1
}

export interface ReelResult {
  blob: Blob;
  type: string;
  extension: "mp4" | "webm";
}

/** The best format this browser can record: MP4 plays everywhere (WhatsApp, Instagram), WebM is the fallback. */
export function reelFormat(): { type: string; extension: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  const candidates: [string, "mp4" | "webm"][] = [
    ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9,opus", "webm"],
    ["video/webm;codecs=vp8,opus", "webm"],
    ["video/webm", "webm"],
  ];
  const found = candidates.find(([type]) => MediaRecorder.isTypeSupported(type));
  return found ? { type: found[0], extension: found[1] } : null;
}

// ------------------------------------------------------------- helpers

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);
const fmt = (n: number) => Math.round(n).toLocaleString("en");

function fontFamily(variable: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.style.fontFamily = `var(${variable}), ${fallback}`;
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  return family;
}

/**
 * Any image as a bitmap the canvas can draw without being tainted: loaded with CORS
 * (GitHub avatars allow it) and rasterised, which also gives SVGs a real size.
 */
async function bitmap(url: string, width = 460, height = width): Promise<ImageBitmap | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const raster = document.createElement("canvas");
    raster.width = width;
    raster.height = height;
    raster.getContext("2d")!.drawImage(img, 0, 0, width, height);
    return await createImageBitmap(raster);
  } catch {
    return null; // a missing picture mustn't stop the video; it just goes without
  }
}

function fill(g: CanvasRenderingContext2D, color: string) {
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
}

function text(
  g: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = "left",
) {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = "alphabetic";
  g.fillText(value, x, y);
}

/** Splits text into lines that fit `width` at the current font. */
function lines(g: CanvasRenderingContext2D, value: string, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of value.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > width && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** Slide-and-fade entrance shared by every scene. */
function enter(g: CanvasRenderingContext2D, t: number, delay = 0) {
  const k = ease((t - delay) / 0.45);
  g.globalAlpha = k;
  g.translate(0, (1 - k) * 60);
}

/**
 * Footer on every scene: whose wrap it is, and where to make one. Status
 * viewers (WhatsApp, Instagram) often never see a caption, so the invitation
 * lives in the picture itself.
 */
function brand(g: CanvasRenderingContext2D, f: Fonts, color: string, login: string) {
  text(g, "Org Wrapped", 80, H - 130, `900 44px ${f.display}`, color);
  text(g, `@${login}`, 80, H - 80, `400 30px ${f.mono}`, color);
  text(g, "make yours →", W - 80, H - 130, `400 30px ${f.mono}`, color, "right");
  text(g, location.host, W - 80, H - 80, `700 34px ${f.mono}`, color, "right");
}

/**
 * The opening title card. It is deliberately still: encoders (Chromium's MP4 in
 * particular) can take a few seconds to settle, and if they do, they settle on this.
 */
function titleCard(g: CanvasRenderingContext2D, f: Fonts, login: string, year: number, avatar: ImageBitmap | null) {
  fill(g, INK);
  const size = 46;
  const gap = 10;
  const x0 = 80;
  [VERMILION, SUN, COBALT, PINK].forEach((color, i) =>
    roundRect(g, x0 + (i % 2) * (size + gap), 150 + Math.floor(i / 2) * (size + gap), size, size, 10, color),
  );
  text(g, "Org Wrapped", 80 + 2 * (size + gap) + 18, 222, `900 64px ${f.display}`, PAPER);
  if (avatar) {
    g.save();
    g.beginPath();
    g.arc(W / 2, 720, 220, 0, Math.PI * 2);
    g.clip();
    g.drawImage(avatar, W / 2 - 220, 500, 440, 440);
    g.restore();
    g.strokeStyle = SUN;
    g.lineWidth = 14;
    g.setLineDash([36, 22]);
    g.beginPath();
    g.arc(W / 2, 720, 254, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }
  text(g, `@${login}`, W / 2, 1110, `400 44px ${f.mono}`, `${PAPER}cc`, "center");
  text(g, String(year), W / 2, 1420, `900 300px ${f.display}`, VERMILION, "center");
  text(g, "Your year in code, wrapped.", W / 2, 1530, `600 52px ${f.text}`, PAPER, "center");
}

// ------------------------------------------------------------- scenes

function scenes(w: Wrap, f: Fonts, avatar: ImageBitmap | null, card: ImageBitmap | null): Scene[] {
  const out: Scene[] = [];
  const login = w.user.login;
  const timed = w.time.sampleSize >= 20 && w.time.peakHour !== null;

  const head = w.headline;
  out.push({
    duration: 2.4,
    draw: (g, t) => {
      fill(g, VERMILION);
      g.save();
      enter(g, t);
      text(g, head.includesPrivate ? "You made" : "You pushed", 80, 420, `900 110px ${f.display}`, "#ffffff");
      text(g, fmt(head.value * ease(t / 1.4)), 80, 1000, `900 360px ${f.display}`, "#ffffff");
      text(g, head.label, 80, 1140, `900 130px ${f.display}`, SUN);
      text(g, `${fmt(w.calendar.activeDays)} days you showed up`, 80, 1320, `600 52px ${f.text}`, "#ffffff");
      g.restore();
      brand(g, f, "#ffffffaa", login);
    },
  });

  if (timed) {
    const peak = w.time.peakHour!;
    const max = Math.max(1, ...w.time.hours);
    out.push({
      duration: 2.6,
      draw: (g, t) => {
        fill(g, NIGHT);
        g.save();
        enter(g, t);
        text(g, "Your power hour", 80, 380, `900 100px ${f.display}`, PAPER);
        text(g, `${String(peak).padStart(2, "0")}:00`, 80, 560, `900 190px ${f.display}`, PINK);
        const grow = ease((t - 0.3) / 1.2);
        for (let h = 0; h < 24; h++) {
          const angle = (h / 24) * Math.PI * 2 - Math.PI / 2;
          const len = 60 + (w.time.hours[h] / max) * 300 * grow;
          g.strokeStyle = h === peak ? PINK : `${PAPER}88`;
          g.lineWidth = 26;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(W / 2 + Math.cos(angle) * 140, 1150 + Math.sin(angle) * 140);
          g.lineTo(W / 2 + Math.cos(angle) * (140 + len), 1150 + Math.sin(angle) * (140 + len));
          g.stroke();
        }
        text(
          g,
          `${Math.round(w.time.afterHoursShare * 100)}% of your commits landed after hours.`,
          80,
          1700,
          `600 44px ${f.text}`,
          `${PAPER}cc`,
        );
        g.restore();
        brand(g, f, `${PAPER}88`, login);
      },
    });
  }

  if (w.calendar.busiestMonth !== null) {
    const m = w.calendar.busiestMonth;
    const max = Math.max(1, ...w.calendar.months);
    out.push({
      duration: 2.3,
      draw: (g, t) => {
        fill(g, PINK);
        g.save();
        enter(g, t);
        text(g, `${MONTHS[m]} was`, 80, 380, `900 110px ${f.display}`, INK);
        text(g, "your month", 80, 500, `900 110px ${f.display}`, INK);
        const grow = ease((t - 0.25) / 1);
        const bw = (W - 160 - 11 * 16) / 12;
        w.calendar.months.forEach((v, i) => {
          const h = Math.max(12, (v / max) * 800 * grow);
          roundRect(g, 80 + i * (bw + 16), 1450 - h, bw, h, 14, i === m ? COBALT : INK);
          text(g, MONTHS[i][0], 80 + i * (bw + 16) + bw / 2, 1520, `700 36px ${f.text}`, INK, "center");
        });
        g.restore();
        brand(g, f, `${INK}aa`, login);
      },
    });
  }

  const langs = w.languages.filter((l) => l.share >= 0.02).slice(0, 4);
  if (langs.length > 0) {
    out.push({
      duration: 2.3,
      draw: (g, t) => {
        fill(g, PAPER);
        g.save();
        enter(g, t);
        text(g, "You spoke mostly", 80, 380, `900 100px ${f.display}`, INK);
        text(g, langs[0].name, 80, 620, `900 220px ${f.display}`, langs[0].color ?? VERMILION);
        const grow = ease((t - 0.3) / 1);
        langs.forEach((l, i) => {
          const y = 820 + i * 190;
          text(g, l.name, 80, y, `700 52px ${f.text}`, INK);
          text(g, `${Math.round(l.share * 100)}%`, W - 80, y, `700 52px ${f.text}`, `${INK}aa`, "right");
          roundRect(g, 80, y + 30, W - 160, 34, 17, `${INK}18`);
          roundRect(g, 80, y + 30, Math.max(34, (W - 160) * (l.share / langs[0].share) * grow), 34, 17, l.color ?? INK);
        });
        g.restore();
        brand(g, f, `${INK}88`, login);
      },
    });
  }

  // Confetti for the nickname: fixed seeds, so the reel looks the same every time.
  const confetti = Array.from({ length: 70 }, (_, i) => ({
    x: (i * 137.5) % W,
    speed: 500 + ((i * 53) % 400),
    size: 18 + ((i * 29) % 22),
    color: [VERMILION, SUN, COBALT, PINK, PAPER][i % 5],
    spin: ((i % 7) - 3) * 0.8,
    delay: (i % 10) * 0.05,
  }));
  out.push({
    duration: 3,
    draw: (g, t) => {
      fill(g, INK);
      text(g, `In ${w.year}, you were`, 80, 520, `900 90px ${f.display}`, `${PAPER}cc`);
      const k = ease((t - 0.35) / 0.6);
      g.save();
      g.globalAlpha = k;
      g.translate(80, 900);
      g.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k);
      g.font = `900 180px ${f.display}`;
      lines(g, w.nickname.title, W - 160).forEach((line, i) => text(g, line, 0, i * 170, `900 180px ${f.display}`, PINK));
      g.restore();
      if (t > 0.6) {
        for (const c of confetti) {
          const ct = t - 0.6 - c.delay;
          if (ct < 0) continue;
          g.save();
          g.translate(c.x, -40 + ct * c.speed);
          g.rotate(ct * c.spin);
          g.fillStyle = c.color;
          g.fillRect(-c.size / 2, -c.size / 2, c.size, c.size);
          g.restore();
        }
      }
      brand(g, f, `${PAPER}88`, login);
    },
  });

  out.push({
    duration: 3,
    draw: (g, t) => {
      fill(g, INK);
      if (card) {
        const k = ease(t / 0.8);
        const cw = 860 * (0.9 + 0.1 * k);
        const ch = cw * 1.25;
        g.save();
        g.globalAlpha = k;
        g.shadowColor = "rgba(0,0,0,.5)";
        g.shadowBlur = 60;
        g.beginPath();
        g.roundRect((W - cw) / 2, 200, cw, ch, 40);
        g.clip();
        g.drawImage(card, (W - cw) / 2, 200, cw, ch);
        g.restore();
      }
      g.save();
      enter(g, t, 0.6);
      text(g, "Get yours at", W / 2, 1600, `600 48px ${f.text}`, `${PAPER}cc`, "center");
      text(g, location.host, W / 2, 1700, `900 84px ${f.display}`, SUN, "center");
      g.restore();
    },
  });

  return out;
}

// ------------------------------------------------------------- recording

export async function recordReel(
  wrap: Wrap,
  cardUrl: string,
  onProgress: (fraction: number) => void,
  options: { music: boolean } = { music: true },
): Promise<ReelResult> {
  const format = reelFormat();
  if (!format) throw new Error("This browser can't record video.");

  await document.fonts.ready;
  const fonts: Fonts = {
    display: fontFamily("--font-sofia", "sans-serif"),
    text: fontFamily("--font-instrument", "sans-serif"),
    mono: fontFamily("--font-jetbrains", "monospace"),
  };
  const [avatar, card] = await Promise.all([
    bitmap(
      wrap.user.avatarUrl.startsWith("data:")
        ? wrap.user.avatarUrl
        : `${wrap.user.avatarUrl}${wrap.user.avatarUrl.includes("?") ? "&" : "?"}s=460`,
    ),
    bitmap(cardUrl, 864, 1080), // the share card is 4:5
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = OUT_W;
  canvas.height = OUT_H;
  const g = canvas.getContext("2d")!;
  g.scale(OUT_W / W, OUT_H / H);
  const list = scenes(wrap, fonts, avatar, card);
  const total = list.reduce((s, sc) => s + sc.duration, 0);

  // Frame rate 0: the canvas sends a frame only when told to (requestFrame), so the
  // recorder gets exactly the frames drawn here, none dropped and none duplicated.
  const video = canvas.captureStream(0);
  const canvasTrack = video.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
  let music: Soundtrack | null = null;
  if (options.music) {
    music = new Soundtrack();
    await music.start(wrap.nickname.mood).catch(() => (music = null));
    music
      ?.captureStream()
      ?.getAudioTracks()
      .forEach((track) => video.addTrack(track));
  }

  const recorder = new MediaRecorder(video, { mimeType: format.type, videoBitsPerSecond: BITRATE });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  const drawAt = (elapsed: number) => {
    let start = 0;
    for (const scene of list) {
      if (elapsed < start + scene.duration || scene === list.at(-1)) {
        const t = Math.min(scene.duration, elapsed - start);
        g.save();
        scene.draw(g, t, t / scene.duration);
        g.restore();
        return;
      }
      start += scene.duration;
    }
  };

  recorder.start(250);
  // Every frame moves the reel on by exactly 1/FPS, paced by a timer rather than
  // requestAnimationFrame (which pauses in background tabs). The same reel on every device.
  const frames = Math.ceil(total * FPS) + SETTLE_FRAMES + TAIL_FRAMES;
  // Only Chromium's MP4 encoder needs the pause/resume nudge below; Safari can cut the video at a pause.
  const nudge = format.extension === "mp4" && "userAgentData" in navigator;
  await new Promise<void>((resolve) => {
    let n = 0;
    let started = performance.now();
    const tick = () => {
      if (n < SETTLE_FRAMES) titleCard(g, fonts, wrap.user.login, wrap.year, avatar);
      else drawAt(Math.min(total, (n - SETTLE_FRAMES) / FPS));
      canvasTrack.requestFrame();
      onProgress(Math.min(1, n / frames));
      if (++n > frames) return resolve();
      if (nudge && n === SETTLE_FRAMES && recorder.state === "recording") {
        // A pause and resume once the title card has played flushes the encoder, which
        // otherwise (in Chromium's MP4 path) drops the first seconds of motion.
        recorder.pause();
        setTimeout(() => {
          recorder.resume();
          started = performance.now() - (n * 1000) / FPS;
          tick();
        }, 60);
        return;
      }
      // Aim each frame at its own moment, so small delays don't add up.
      setTimeout(tick, Math.max(0, started + (n * 1000) / FPS - performance.now()));
    };
    tick();
  });
  // Ask for everything recorded so far, give the encoder a moment to hand it over, then stop.
  recorder.requestData();
  await new Promise((r) => setTimeout(r, 400));
  recorder.stop();
  await done;
  await music?.stop();
  video.getTracks().forEach((track) => track.stop());
  return { blob: new Blob(chunks, { type: format.type.split(";")[0] }), type: format.type, extension: format.extension };
}
