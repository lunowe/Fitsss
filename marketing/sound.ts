/**
 * A small drum machine. Writes the soundtrack for a film from its cue sheet:
 * a four-on-the-floor groove plus one sound per cut. All synthesised here, so
 * there is nothing to license; swap it for a trending sound when posting.
 */
const RATE = 44100;
const BEAT = 0.5;

export interface CueSheet {
  seconds: number;
  /** [time, sound, level] */
  cues: [number, string, number][];
  /** Stretches during which the beat plays. */
  groove: [number, number][];
}

export function renderSound({ seconds, cues, groove }: CueSheet): Buffer {
  const length = Math.ceil(seconds * RATE);
  const left = new Float32Array(length);
  const right = new Float32Array(length);
  let seed = 7;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };

  /** Mixes `voice(time)` in at `at`, panned -1..1. */
  const add = (at: number, duration: number, level: number, voice: (t: number) => number, pan = 0) => {
    const from = Math.round(at * RATE);
    const n = Math.round(duration * RATE);
    for (let i = 0; i < n && from + i < length; i++) {
      if (from + i < 0) continue;
      // A 2 ms fade at both ends keeps cuts from clicking.
      const edge = Math.min(1, i / 88, (n - i) / 88);
      const v = voice(i / RATE) * level * edge;
      left[from + i] += v * Math.min(1, 1 - pan);
      right[from + i] += v * Math.min(1, 1 + pan);
    }
  };
  const TAU = Math.PI * 2;
  const sweep = (from: number, to: number, speed: number) => (t: number) =>
    Math.sin(TAU * (to * t + ((from - to) / speed) * (1 - Math.exp(-speed * t))));
  /** Noise through a one-pole high-pass; `k` near 1 keeps only the fizz. */
  const fizz = (k: number) => {
    let low = 0;
    return () => {
      const x = noise();
      low += (1 - k) * (x - low);
      return x - low;
    };
  };
  const warm = (cutoff: (t: number) => number) => {
    let low = 0;
    return (t: number) => (low += cutoff(t) * (noise() - low));
  };

  const kick = (at: number, level = 0.95) => {
    const body = sweep(170, 46, 34);
    add(at, 0.32, level, (t) => Math.tanh(1.8 * body(t) * Math.exp(-9 * t)));
  };
  const clap = (at: number, level = 0.4) => {
    const f = fizz(0.72);
    add(at, 0.2, level, (t) => f() * (Math.exp(-28 * t) + 0.6 * Math.exp(-90 * Math.abs(t - 0.014))));
  };
  const hat = (at: number, level = 0.13, open = false) => {
    const f = fizz(0.2);
    add(at, open ? 0.16 : 0.05, level, (t) => f() * Math.exp((open ? -18 : -70) * t), 0.2);
  };
  // F minor, one bar each: Fm, Ab, Eb, C.
  const ROOTS = [43.65, 51.91, 38.89, 32.7];
  const CHORDS = [[0, 3, 7, 10], [0, 4, 7, 11], [0, 4, 7, 9], [0, 4, 7, 10]];
  const bass = (at: number, hz: number, duration: number) => {
    add(at, duration, 0.42, (t) => Math.tanh(2.2 * (Math.sin(TAU * hz * t) + 0.35 * Math.sin(TAU * hz * 2 * t))) * Math.exp(-3.2 * t));
  };
  const stab = (at: number, bar: number, level = 0.075) => {
    CHORDS[bar].forEach((semi, i) => {
      const hz = ROOTS[bar] * 8 * 2 ** (semi / 12);
      add(at, 0.24, level, (t) => {
        const phase = (hz * t) % 1;
        return (Math.sin(TAU * hz * t) + 0.45 * (phase < 0.5 ? 1 : -1) * Math.exp(-16 * t)) * Math.exp(-11 * t);
      }, (i - 1.5) * 0.35);
    });
  };

  for (const [from, to] of groove) {
    for (let step = Math.ceil(from / (BEAT / 4)); step * (BEAT / 4) < to - 0.01; step++) {
      const at = step * (BEAT / 4);
      const beat = step / 4;
      const bar = Math.floor(beat / 4) % 4;
      const inBar = step % 16;
      if (step % 4 === 0) kick(at);
      if (step % 8 === 4) clap(at);
      if (step % 4 === 2) hat(at, 0.15, true);
      else hat(at + (step % 2 ? 0.012 : 0), 0.07);
      if ([2, 3, 6, 10, 11, 14].includes(inBar)) bass(at, ROOTS[bar] * (inBar === 11 ? 2 : 1), 0.2);
      if ([3, 6, 11, 14].includes(inBar)) stab(at, bar);
    }
  }

  for (const [at, sound, level] of cues) {
    switch (sound) {
      case "slam":
        kick(at, 0.9 * level);
        clap(at, 0.55 * level);
        stab(at, 0, 0.12 * level);
        break;
      case "hit":
        kick(at, level);
        clap(at, 0.6 * level);
        [0, 3, 7, 12, 15].forEach((semi, i) => {
          const hz = 349.23 * 2 ** (semi / 12);
          add(at, 1.4, 0.1 * level, (t) => (Math.sin(TAU * hz * t) + 0.3 * Math.sin(TAU * hz * 2.01 * t)) * Math.exp(-3 * t), (i - 2) * 0.3);
        });
        break;
      case "thud":
        add(at, 0.14, 0.3 * level, (t) => sweep(150, 70, 30)(t) * Math.exp(-26 * t));
        add(at, 0.05, 0.12 * level, warm(() => 0.25));
        break;
      case "tick": {
        add(at, 0.05, 0.3 * level, (t) => Math.sin(TAU * 1900 * t) * Math.exp(-110 * t) + 0.5 * Math.sin(TAU * 620 * t) * Math.exp(-70 * t));
        break;
      }
      case "tap":
        add(at, 0.09, 0.5 * level, (t) => sweep(900, 240, 60)(t) * Math.exp(-48 * t));
        break;
      case "pop":
        add(at, 0.12, 0.42 * level, (t) => Math.sin(TAU * (520 + 2600 * t) * t) * Math.exp(-28 * t));
        break;
      case "whoosh": {
        const air = warm((t) => 0.05 + 0.5 * Math.sin(Math.min(1, t / 0.34) * Math.PI));
        add(at - 0.12, 0.36, 0.42 * level, (t) => air(t) * Math.sin(Math.min(1, t / 0.36) * Math.PI));
        break;
      }
      case "riser": {
        const air = warm((t) => 0.03 + 0.7 * (t / 0.7) ** 2);
        add(at, 0.72, 0.45 * level, (t) => air(t) * (t / 0.7) ** 2);
        break;
      }
    }
  }

  // Soft-limit, then 16-bit stereo WAV.
  let peak = 0.001;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const gain = Math.min(1.5, 1.35 / peak);
  const wav = Buffer.alloc(44 + length * 4);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + length * 4, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(length * 4, 40);
  for (let i = 0; i < length; i++) {
    const tail = Math.min(1, (length - i) / (RATE * 0.05));
    wav.writeInt16LE(Math.round(Math.tanh(left[i] * gain) * 31000 * tail), 44 + i * 4);
    wav.writeInt16LE(Math.round(Math.tanh(right[i] * gain) * 31000 * tail), 46 + i * 4);
  }
  return wav;
}
