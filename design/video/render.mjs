// Render design/video/video.html to an MP4 with narration and music.
//   NODE_PATH=<dir with puppeteer-core> node design/video/render.mjs [out.mp4] [--frames 0,90,300]
// Needs puppeteer-core and ffmpeg. Uses the installed Chrome with a throwaway profile.
// Narration is macOS `say` (NITELITE_VOICE, default Daniel): a scratch track until a real one.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { writeMusic } from "./music.mjs";

const require = createRequire(join(process.env.NODE_PATH || process.cwd(), "x.js"));
const puppeteer = require("puppeteer-core");
const here = dirname(fileURLToPath(import.meta.url));
const FPS = 30;
const VOICE = process.env.NITELITE_VOICE || "Daniel", RATE = process.env.NITELITE_VOICE_RATE || "200";
const args = process.argv.slice(2);
const stills = args.includes("--frames") ? args[args.indexOf("--frames") + 1].split(",").map(Number) : null;
const out = resolve(args.find((a) => a.endsWith(".mp4")) || join(here, "../../dist/nitelite-promo.mp4"));
const audioDir = join(dirname(out), "video-audio");
mkdirSync(audioDir, { recursive: true });

const profile = mkdtempSync(join(tmpdir(), "nitelite-video-"));
const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  userDataDir: profile,
  args: ["--hide-scrollbars", "--force-device-scale-factor=1"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1080 });
const url = "file://" + join(here, "video.html");

// 1. Record each narration line (cached by voice + text) and measure it
await page.goto(url);
const lines = await page.evaluate(() => window.VO_LINES);
const files = {}, lengths = {};
for (const line of lines) {
  const f = join(audioDir, createHash("sha1").update(`${VOICE}|${RATE}|${line}`).digest("hex").slice(0, 12) + ".aiff");
  if (!existsSync(f)) execFileSync("say", ["-v", VOICE, "-r", RATE, "-o", f, line]);
  files[line] = f;
  lengths[line] = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
}
// 2. Reload with the real lengths, so shots stretch to fit their lines
await page.evaluateOnNewDocument((v) => { window.VOICE = v; }, lengths);
await page.goto(url);
const { duration, track, cues } = await page.evaluate(() => ({ duration: window.DURATION + 0.4, track: window.VO_TRACK, cues: window.MUSIC_CUES }));
const frame = (t) => page.evaluate((t) => { window.render(t); return document.getElementById("c").toDataURL("image/png").split(",")[1]; }, t);

if (stills) {
  for (const f of stills) writeFileSync(join(dirname(out), `frame-${f}.png`), Buffer.from(await frame(f / FPS), "base64"));
  console.log(`wrote ${stills.length} stills to ${dirname(out)}`);
} else {
  // 3. Picture
  const silent = join(profile, "silent.mp4");
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", silent], { stdio: ["pipe", "inherit", "inherit"] });
  const total = Math.ceil(duration * FPS);
  for (let i = 0; i < total; i++) {
    const buf = Buffer.from(await frame(i / FPS), "base64");
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));

  // 4. Sound: the rag, ducked under the narration
  const music = join(profile, "music.wav");
  writeMusic(music, { duration, end: cues.end });
  const inputs = ["-i", silent, "-i", music], filters = [];
  track.forEach(({ line, at }, i) => {
    inputs.push("-i", files[line]);
    const ms = Math.round(at * 1000);
    filters.push(`[${i + 2}:a]aresample=44100,aformat=channel_layouts=mono,adelay=${ms}|${ms}[v${i}]`);
  });
  filters.push(`${track.map((_, i) => `[v${i}]`).join("")}amix=inputs=${track.length}:normalize=0,volume=1.6,asplit[vo][key]`);
  filters.push(`[1:a]volume=0.32[m]`, `[m][key]sidechaincompress=threshold=0.02:ratio=8:attack=15:release=350[duck]`);
  filters.push(`[duck][vo]amix=inputs=2:normalize=0,alimiter=limit=0.95,aformat=channel_layouts=stereo,apad[a]`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filters.join(";"),
    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", duration.toFixed(2), "-movflags", "+faststart", out]);
  console.log(`${out} (${total} frames, ${duration.toFixed(2)}s, voice: ${VOICE})`);
}
await browser.close();
rmSync(profile, { recursive: true, force: true });
