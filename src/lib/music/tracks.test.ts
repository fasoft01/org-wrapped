import { describe, expect, it } from "vitest";
import { chordTones, midiToHz, TRACKS } from "./tracks";

describe("soundtracks", () => {
  it("has well-formed one-bar patterns for every mood", () => {
    for (const [mood, track] of Object.entries(TRACKS)) {
      for (const key of ["kick", "snare", "hat", "bass", "arp"] as const) {
        expect(track[key], `${mood}.${key}`).toHaveLength(16);
      }
      expect(track.kick + track.snare + track.hat).toMatch(/^[.1-9]+$/);
      expect(track.bass).toMatch(/^[.xo]+$/);
      expect(track.arp).toMatch(/^[.0-5]+$/);
      expect(track.progression.every((d) => d >= 0 && d < track.scale.length)).toBe(true);
    }
  });

  it("builds triads from the scale", () => {
    // C major, degree 0 = C E G; degree 4 (V) = G B D
    expect(chordTones(TRACKS.dawn, 0).slice(0, 3)).toEqual([48, 52, 55]);
    expect(chordTones(TRACKS.dawn, 4).slice(0, 3)).toEqual([55, 59, 62]);
  });

  it("tunes A4 to 440Hz", () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(57)).toBeCloseTo(220);
  });
});
