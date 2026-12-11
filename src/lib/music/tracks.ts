import type { Mood } from "../wrap/types";

/**
 * Original soundtracks, written as data. Every sound is synthesised in the
 * browser (no samples, no licensed audio), so the repo stays MIT and the
 * page loads nothing extra.
 *
 * Patterns are 16 sixteenth-notes (one bar). In drum patterns a digit is the
 * hit's velocity (1-9) and "." is a rest. Chords are scale degrees (0-based)
 * of the track's scale, one per bar, looping.
 */
export interface Track {
  title: string;
  bpm: number;
  /** MIDI note of the scale's tonic for the bass register. */
  root: number;
  scale: number[];
  progression: number[];
  /** Delays every second sixteenth by this fraction of a sixteenth (0 = straight). */
  swing: number;
  kick: string;
  snare: string;
  hat: string;
  /** Bass rhythm: "x" plays the chord root, "o" the fifth, "." rests. */
  bass: string;
  /** Arpeggio steps: index into the chord's tones (0-5 spanning two octaves), "." rests. */
  arp: string;
  /** Lowpass on the whole mix, in Hz; lower is warmer and dustier. */
  tone: number;
  /** Vinyl crackle level, 0-1. */
  crackle: number;
  pad: OscillatorType;
  lead: OscillatorType;
}

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

export const TRACKS: Record<Mood, Track> = {
  night: {
    title: "Midnight Merge",
    bpm: 78,
    root: 45, // A2
    scale: MINOR,
    progression: [0, 5, 3, 4], // i VI iv v
    swing: 0.28,
    kick: "7.....5...7.....",
    snare: "....7.......7..2",
    hat: "3.2.3.2.3.2.3.24",
    bass: "x.....x...o.....",
    arp: "0..2..4...2..1..",
    tone: 2600,
    crackle: 0.5,
    pad: "triangle",
    lead: "sine",
  },
  dawn: {
    title: "Sunrise Deploy",
    bpm: 104,
    root: 48, // C3
    scale: MAJOR,
    progression: [0, 4, 5, 3], // I V vi IV
    swing: 0.08,
    kick: "8...6...8...6...",
    snare: "....7.......7...",
    hat: "..4...4...4...45",
    bass: "x..x..o.x..x..o.",
    arp: "0.2.4.2.3.2.4.5.",
    tone: 9000,
    crackle: 0,
    pad: "sawtooth",
    lead: "triangle",
  },
  hype: {
    title: "Ship It (Club Mix)",
    bpm: 124,
    root: 41, // F2
    scale: MINOR,
    progression: [0, 0, 5, 6], // i i VI VII
    swing: 0,
    kick: "9...9...9...9...",
    snare: "....8.......8...",
    hat: "..6...6...6...6.",
    bass: ".xox.xox.xox.xox",
    arp: "0240240242402402",
    tone: 12000,
    crackle: 0,
    pad: "sawtooth",
    lead: "square",
  },
  steady: {
    title: "Green Checks",
    bpm: 96,
    root: 43, // G2
    scale: MAJOR,
    progression: [0, 5, 3, 4], // I vi IV V
    swing: 0.12,
    kick: "8.....6.8.......",
    snare: "....7.......7...",
    hat: "4.4.4.4.4.4.4.4.",
    bass: "x...x.o.x...x.o.",
    arp: "0...2...4...2...",
    tone: 6000,
    crackle: 0.15,
    pad: "triangle",
    lead: "triangle",
  },
  craft: {
    title: "Refactor Rain",
    bpm: 88,
    root: 50, // D3
    scale: DORIAN,
    progression: [0, 3, 0, 6], // i IV i VII
    swing: 0.18,
    kick: "7.......7..5....",
    snare: "....6.......6...",
    hat: "3.3.3.33.3.3.3.3",
    bass: "x.......x..o....",
    arp: "0.1.2.4.2.1.3.2.",
    tone: 4200,
    crackle: 0.3,
    pad: "sine",
    lead: "sine",
  },
};

/** MIDI notes of the triad on `degree`, plus the same three an octave up. */
export function chordTones(track: Track, degree: number, octaveShift = 0): number[] {
  const note = (step: number) => {
    const octave = Math.floor(step / track.scale.length);
    return track.root + 12 * (octave + octaveShift) + track.scale[step % track.scale.length];
  };
  const triad = [note(degree), note(degree + 2), note(degree + 4)];
  return [...triad, ...triad.map((n) => n + 12)];
}

export const midiToHz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
