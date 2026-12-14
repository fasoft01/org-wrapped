import type { Mood } from "../wrap/types";
import { chordTones, midiToHz, TRACKS, type Track } from "./tracks";

const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;
const VOLUME = 0.55;

/**
 * A tiny step sequencer on the Web Audio API. It schedules a little ahead of
 * the audio clock (the classic "two clocks" pattern), so timing stays tight
 * even when the main thread is busy animating cards.
 *
 * Browsers only allow audio after a user gesture: call `start()` from a click.
 */
export class Soundtrack {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private out!: DynamicsCompressorNode;
  private bus!: BiquadFilterNode;
  private echo!: DelayNode;
  private noise!: AudioBuffer;
  private crackleSource: AudioBufferSourceNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private track: Track = TRACKS.steady;
  private step = 0;
  private nextTime = 0;
  private muted = false;

  get title() {
    return this.track.title;
  }

  async start(mood: Mood): Promise<void> {
    if (!this.ctx) this.setup();
    const ctx = this.ctx!;
    await ctx.resume();
    this.track = TRACKS[mood];
    this.bus.frequency.setTargetAtTime(this.track.tone, ctx.currentTime, 0.2);
    this.echo.delayTime.setValueAtTime((60 / this.track.bpm) * 0.75, ctx.currentTime); // dotted eighth
    this.startCrackle();
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.fadeTo(this.muted ? 0 : VOLUME, 1.2);
    if (!this.timer) this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx) this.fadeTo(muted ? 0 : VOLUME, 0.25);
  }

  /** A soft filtered-noise swoosh, played on card changes. */
  swoosh() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 2;
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(6000, t + 0.35);
    const gain = this.envelope(t, 0.08, 0.05, 0.35);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t, Math.random() * 1.5, 0.45);
  }

  /** The music as a media stream, for recording the story as a video. Call after start(). */
  captureStream(): MediaStream | null {
    if (!this.ctx) return null;
    const destination = this.ctx.createMediaStreamDestination();
    this.out.connect(destination);
    return destination.stream;
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!this.ctx) return;
    const ctx = this.ctx;
    this.ctx = null;
    this.fadeTo(0, 0.4, ctx);
    await new Promise((r) => setTimeout(r, 450));
    await ctx.close().catch(() => undefined);
  }

  // ------------------------------------------------------------- set-up

  private setup() {
    const ctx = new AudioContext();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4;
    this.bus = ctx.createBiquadFilter();
    this.bus.type = "lowpass";
    this.bus.frequency.value = 8000;
    this.out = compressor;
    this.master.connect(this.bus).connect(compressor).connect(ctx.destination);

    // A dotted-eighth echo that only the lead and pad feed into.
    this.echo = ctx.createDelay(1);
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.28;
    this.echo.connect(feedback).connect(this.echo);
    this.echo.connect(wet).connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  private startCrackle() {
    const ctx = this.ctx!;
    this.crackleSource?.stop();
    this.crackleSource = null;
    if (!this.track.crackle) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.9 : (Math.random() * 2 - 1) * 0.012;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0.35 * this.track.crackle;
    src.connect(gain).connect(this.master);
    src.start();
    this.crackleSource = src;
  }

  private fadeTo(level: number, seconds: number, ctx = this.ctx) {
    if (!ctx) return;
    const g = this.master.gain;
    g.cancelScheduledValues(ctx.currentTime);
    g.setValueAtTime(g.value, ctx.currentTime);
    g.linearRampToValueAtTime(level, ctx.currentTime + seconds);
  }

  // ---------------------------------------------------------- scheduler

  private schedule() {
    const ctx = this.ctx;
    if (!ctx) return;
    const sixteenth = 60 / this.track.bpm / 4;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD_S) {
      const swing = this.step % 2 === 1 ? this.track.swing * sixteenth : 0;
      this.playStep(this.step, this.nextTime + swing, sixteenth);
      this.nextTime += sixteenth;
      this.step = (this.step + 1) % (16 * this.track.progression.length * 2);
    }
  }

  private playStep(step: number, t: number, sixteenth: number) {
    const tr = this.track;
    const i = step % 16;
    const bar = Math.floor(step / 16);
    const degree = tr.progression[bar % tr.progression.length];
    const chord = chordTones(tr, degree);

    const hit = (pattern: string) => (pattern[i] === "." ? 0 : Number(pattern[i]) / 9);
    if (hit(tr.kick)) this.kick(t, hit(tr.kick));
    if (hit(tr.snare)) this.snare(t, hit(tr.snare));
    if (hit(tr.hat)) this.hat(t, hit(tr.hat));

    const b = tr.bass[i];
    if (b !== ".") this.bass(t, midiToHz(chord[b === "o" ? 2 : 0]), sixteenth * 2);
    if (i === 0)
      this.pad(
        t,
        chord.slice(0, 3).map((n) => midiToHz(n + 12)),
        sixteenth * 16,
      );

    // The melody sits out every fourth bar, which keeps the loop breathing.
    const a = tr.arp[i];
    if (a !== "." && bar % 4 !== 3) this.lead(t, midiToHz(chord[Number(a)] + 24), sixteenth * 1.6);
  }

  // -------------------------------------------------------- instruments

  private envelope(t: number, peak: number, attack: number, release: number): GainNode {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    return gain;
  }

  private kick(t: number, velocity: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    const gain = this.envelope(t, 0.9 * velocity, 0.004, 0.32);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  private snare(t: number, velocity: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1400;
    src
      .connect(hp)
      .connect(this.envelope(t, 0.4 * velocity, 0.002, 0.16))
      .connect(this.master);
    src.start(t, Math.random(), 0.2);
    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(190, t);
    body.connect(this.envelope(t, 0.25 * velocity, 0.002, 0.08)).connect(this.master);
    body.start(t);
    body.stop(t + 0.12);
  }

  private hat(t: number, velocity: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 7500;
    src
      .connect(hp)
      .connect(this.envelope(t, 0.13 * velocity, 0.001, 0.045))
      .connect(this.master);
    src.start(t, Math.random(), 0.06);
  }

  private bass(t: number, hz: number, length: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(hz, t);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + length);
    osc
      .connect(lp)
      .connect(this.envelope(t, 0.32, 0.008, length))
      .connect(this.master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  private pad(t: number, freqs: number[], length: number) {
    const ctx = this.ctx!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.05, t + length * 0.25);
    gain.gain.linearRampToValueAtTime(0.0001, t + length * 1.05);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    gain.connect(lp).connect(this.master);
    lp.connect(this.echo);
    for (const hz of freqs) {
      for (const detune of [-7, 7]) {
        const osc = ctx.createOscillator();
        osc.type = this.track.pad;
        osc.frequency.value = hz;
        osc.detune.value = detune;
        osc.connect(gain);
        osc.start(t);
        osc.stop(t + length * 1.1);
      }
    }
  }

  private lead(t: number, hz: number, length: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = this.track.lead;
    osc.frequency.setValueAtTime(hz, t);
    const gain = this.envelope(t, this.track.lead === "square" ? 0.05 : 0.11, 0.006, length);
    osc.connect(gain);
    gain.connect(this.master);
    gain.connect(this.echo);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }
}
