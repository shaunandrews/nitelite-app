// A little silent-film piano rag, synthesized from scratch (no samples, no licences).
//   writeMusic(out.wav, { duration, end })  — `end` is when the end card lands: the
//   rag resolves there and rings out.
import { writeFileSync } from "node:fs";

const RATE = 44100, BPM = 116, BEAT = 60 / BPM, BAR = BEAT * 4;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// C, C, A7, A7, D7, G7, C, G7: the old ragtime circle. [bass root, chord tones]
const CHORDS = { C: [48, [60, 64, 67]], A7: [45, [61, 64, 67]], D7: [50, [62, 66, 69]], G7: [43, [59, 62, 65]] };
const PROGRESSION = ["C", "C", "A7", "A7", "D7", "G7", "C", "G7"];

function piano(buf, freq, start, dur, vel) {
  // a few decaying harmonics, two strings a hair out of tune (honky-tonk)
  const s0 = Math.floor(start * RATE), len = Math.floor((dur + 0.4) * RATE);
  for (const detune of [0.997, 1.003]) {
    for (let h = 1; h <= 6; h++) {
      const f = freq * h * detune, amp = (vel * Math.pow(0.55, h - 1)) / 2, decay = 1.6 + h * 1.1;
      if (f > RATE / 2) break;
      for (let i = 0; i < len && s0 + i < buf.length; i++) {
        const t = i / RATE;
        const env = Math.min(1, t / 0.004) * Math.exp(-decay * t) * (t > dur ? Math.exp(-(t - dur) * 14) : 1);
        buf[s0 + i] += amp * env * Math.sin(2 * Math.PI * f * t);
      }
    }
  }
}

export function writeMusic(out, { duration, end }) {
  const buf = new Float32Array(Math.ceil(duration * RATE));
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // the rag, bar by bar, until the end card
  for (let bar = 0; bar * BAR < end - 0.05; bar++) {
    const [root, tones] = CHORDS[PROGRESSION[bar % PROGRESSION.length]], t0 = bar * BAR;
    // left hand: oom-pah stride
    piano(buf, midi(root - 12), t0, BEAT * 0.9, 0.5);
    tones.forEach((n) => piano(buf, midi(n - 12), t0 + BEAT, BEAT * 0.45, 0.22));
    piano(buf, midi(root - 5), t0 + BEAT * 2, BEAT * 0.9, 0.45);
    tones.forEach((n) => piano(buf, midi(n - 12), t0 + BEAT * 3, BEAT * 0.45, 0.22));
    // right hand: syncopated chord tones, a little different every bar
    const rhythm = [0, 0.75, 1.5, 2, 2.5, 3.25];
    rhythm.forEach((b, i) => {
      if (t0 + b * BEAT >= end) return;
      const n = tones[(i + bar + Math.floor(rand() * 2)) % 3] + (i % 3 === 2 ? 12 : 0);
      piano(buf, midi(n + 12), t0 + b * BEAT, BEAT * 0.6, 0.28 + rand() * 0.06);
    });
  }
  // the button: a rolled C chord on the end card, left to ring
  [36, 48, 55, 60, 64, 67, 72, 76].forEach((n, i) => piano(buf, midi(n), end + i * 0.025, 3.5, 0.32));
  // a faint projector crackle
  for (let i = 0; i < buf.length; i++) if (rand() < 0.0004) buf[i] += (rand() - 0.5) * 0.25;

  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const fadeFrom = buf.length - RATE * 0.8;
  const pcm = Buffer.alloc(44 + buf.length * 2);
  pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + buf.length * 2, 4); pcm.write("WAVEfmt ", 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22); pcm.writeUInt32LE(RATE, 24);
  pcm.writeUInt32LE(RATE * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(buf.length * 2, 40);
  buf.forEach((v, i) => {
    const fade = i > fadeFrom ? 1 - (i - fadeFrom) / (buf.length - fadeFrom) : 1;
    pcm.writeInt16LE(Math.round((v / peak) * 0.9 * fade * 32767), 44 + i * 2);
  });
  writeFileSync(out, pcm);
}
