/**
 * Records the AXIOM demo video from the real application.
 *
 *   npx tsx video/record.ts            # records the scenes in video/scenes.ts against BASE_URL (default: live site)
 *
 * Pipeline: narration lines -> Kokoro TTS (video/tts.py, local) -> each scene is driven by Playwright in Edge
 * while a CDP screencast captures 1920x1080 frames; each narration line starts at a logged time and its captions,
 * cursor and chip are drawn by a recording-only overlay (video/overlay.js). FFmpeg then turns the frames into
 * constant 30 fps video, places every narration line at the time it actually started, and joins the scenes.
 * A scene's assertions run during recording, so a failed check aborts the take instead of producing a video.
 */
import { chromium, type Page, type CDPSession, type Locator } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chunk } from "./captions";
import { SCENES, VOICE, observed, type Scene } from "./scenes";

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(__dirname, "out");
const BASE_URL = process.env.BASE_URL ?? "https://axiom-os-one.vercel.app";
const PY = process.env.TTS_PYTHON ?? path.resolve(ROOT, "..", "tts-venv", "Scripts", "python.exe");
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const FPS = 30;
const GAP = 0.35; // seconds of silence between narration lines
const DRY = !!process.env.DRY; // walk the scenes and run every assertion, without narration timing, capture or encoding

const only = process.argv.slice(2);
const scenes = only.length ? SCENES.filter((s) => only.includes(s.id)) : SCENES;
const scenesToRun = scenes;

// ---------- narration ----------
type Line = { id: string; say: string; text: string };
const lines: Line[] = scenes.flatMap((s) => s.lines.map((l, i) => ({ id: `${s.id}-${i}`, say: l.say ?? l.text, text: l.text })));
// A missing manifest value must stop the recording, never reach a caption or the narrator.
for (const l of lines) {
  const bad = /\b(undefined|null|NaN)\b|\[object |\$\{/.exec(`${l.text} ${l.say}`);
  if (bad) throw new Error(`${l.id}: placeholder "${bad[0]}" in narration: ${l.text}`);
}
const audioDir = path.join(OUT, "audio");
mkdirSync(audioDir, { recursive: true });
const hashFile = path.join(audioDir, "hashes.json");
const hashes: Record<string, string> = existsSync(hashFile) ? JSON.parse(readFileSync(hashFile, "utf8")) : {};
const durFile = path.join(audioDir, "durations.json");
const durations: Record<string, number> = existsSync(durFile) ? JSON.parse(readFileSync(durFile, "utf8")) : {};
const SPEED = Number(process.env.SPEED ?? 1.12);
const h = (l: Line) => createHash("sha1").update(`${VOICE}|${SPEED}|${l.say}`).digest("hex");
const todo = DRY ? [] : lines.filter((l) => hashes[l.id] !== h(l) || !existsSync(path.join(audioDir, `${l.id}.wav`)));
if (todo.length) {
  console.log(`Narration: rendering ${todo.length} line(s) with Kokoro (${VOICE})…`);
  const req = path.join(audioDir, "request.json");
  writeFileSync(req, JSON.stringify(todo.map((l) => ({ id: l.id, say: l.say, voice: VOICE, speed: SPEED }))));
  const res = execFileSync(PY, [path.join(__dirname, "tts.py"), req, audioDir], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  Object.assign(durations, JSON.parse(res.trim().split("\n").pop()!));
  for (const l of todo) hashes[l.id] = h(l);
  writeFileSync(hashFile, JSON.stringify(hashes, null, 2));
  writeFileSync(durFile, JSON.stringify(durations, null, 2));
}
if (process.env.TTS_ONLY) {
  // Narration length only: per scene and total, to check the cut fits before recording.
  let total = 0;
  for (const s of scenes) {
    const t = s.lines.reduce((a, _, i) => a + (durations[`${s.id}-${i}`] ?? 0) + GAP, 0);
    total += t;
    console.log(`${s.id.padEnd(18)} ${t.toFixed(1)} s`);
  }
  console.log(`narration total ${total.toFixed(1)} s`);
  process.exit(0);
}

// ---------- capture ----------
type Frame = { file: string; t: number };
async function startCapture(page: Page, dir: string) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const cdp: CDPSession = await page.context().newCDPSession(page);
  const frames: Frame[] = [];
  let n = 0;
  cdp.on("Page.screencastFrame", (f: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
    const file = path.join(dir, `f${String(++n).padStart(6, "0")}.jpg`);
    writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp ?? Date.now() / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  // Nudge a repaint so the first frame arrives immediately.
  await page.evaluate(() => window.scrollBy(0, 0));
  const t0 = Date.now() / 1000;
  return {
    t0,
    async stop() {
      await cdp.send("Page.stopScreencast").catch(() => {});
      await cdp.detach().catch(() => {});
      return frames;
    },
  };
}

// ---------- helpers given to scenes ----------
type Item = { value: string; label: string; accent?: boolean };
export type Card = { kicker: string; title?: string; steps?: { t: string; d?: string; i?: string }[]; quote?: string; items?: Item[]; cols?: { head?: string; accent?: boolean; items: Item[] }[]; body?: string; foot?: string; note?: string; wide?: boolean; full?: boolean };
export type Ctx = {
  page: Page;
  /** Wait until `sec` seconds into the current narration line. */
  at: (sec: number) => Promise<void>;
  /** Move the visible cursor smoothly to an element (or point) and optionally click it. */
  point: (target: Locator | { x: number; y: number }, opts?: { click?: boolean; hover?: number }) => Promise<void>;
  /** Types like a person; `ms` is the base delay per character. */
  type: (text: string, ms?: number) => Promise<void>;
  zoom: (target: Locator | null, scale?: number) => Promise<void>;
  chip: (text: string) => Promise<void>;
  card: (card: Card | null) => Promise<void>;
  /** Highlight a stage of the objective lifecycle indicator (Understand … Audit); -1 hides it. */
  stage: (i: number) => Promise<void>;
  /** Show a keyboard shortcut hint ("Ctrl K"); "" hides it. */
  key: (keys: string) => Promise<void>;
  line: (i: number) => Promise<void>;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

async function recordScene(page: Page, scene: Scene) {
  const dir = path.join(OUT, "frames", scene.id);
  await scene.setup?.(page, BASE_URL);
  await page.evaluate(() => (window as unknown as { __axv?: { set: (p: object) => void } }).__axv?.set({ cap: "", card: null, key: "" }));
  const cap = DRY ? { t0: Date.now() / 1000, stop: async () => [] as Frame[] } : await startCapture(page, dir);
  const events: { id: string; start: number; dur: number }[] = [];
  let lineStart = 0;
  let free = 0.4; // first line starts 0.4 s in
  let caption = "";
  let mouse = { x: 960, y: 540 };
  const now = () => Date.now() / 1000 - cap.t0;
  const set = (p: object) => page.evaluate((x) => (window as unknown as { __axv?: { set: (p: object) => void } }).__axv?.set(x), p).catch(() => {});

  // Keep the overlay's caption in step even across navigations.
  let live = true;
  const pump = (async () => {
    while (live) {
      await set({ cap: caption });
      await sleep(150);
    }
  })();

  const ctx: Ctx = {
    page,
    at: async (sec) => {
      if (DRY) return;
      const d = lineStart + sec - now();
      if (d > 0) await sleep(d * 1000);
    },
    point: async (target, opts = {}) => {
      let x: number, y: number;
      if ("x" in target && "y" in target && typeof (target as { x: unknown }).x === "number") ({ x, y } = target as { x: number; y: number });
      else {
        const l = target as Locator;
        await l.scrollIntoViewIfNeeded();
        const b = (await l.boundingBox())!;
        x = b.x + b.width / 2;
        y = b.y + b.height / 2;
      }
      const from = { ...mouse };
      const dist = Math.hypot(x - from.x, y - from.y);
      const steps = Math.max(12, Math.min(48, Math.round(dist / 18)));
      for (let i = 1; i <= steps; i++) {
        const k = ease(i / steps);
        await page.mouse.move(from.x + (x - from.x) * k, from.y + (y - from.y) * k);
        await sleep(14);
      }
      mouse = { x, y };
      await sleep(opts.hover ?? 220);
      if (opts.click) await page.mouse.click(x, y);
    },
    type: async (text, ms = 22) => {
      for (const ch of text) {
        await page.keyboard.type(ch);
        await sleep(ms + Math.random() * (ms * 0.8));
      }
    },
    zoom: async (target, scale = 1.25) => {
      if (!target) return void (await page.evaluate(() => (window as unknown as { __axv: { zoom: (s: number, x: number, y: number) => void } }).__axv.zoom(1, 0, 0)));
      const b = (await target.boundingBox())!;
      const sy = await page.evaluate(() => window.scrollY);
      await page.evaluate(([s, x, y]) => (window as unknown as { __axv: { zoom: (s: number, x: number, y: number) => void } }).__axv.zoom(s, x, y), [scale, b.x + b.width / 2, b.y + b.height / 2 + sy] as const);
      await sleep(950);
    },
    chip: (text) => set({ chip: text }) as Promise<void>,
    card: (c) => set({ card: c }) as Promise<void>,
    stage: (i) => set({ stage: i }) as Promise<void>,
    key: (k) => set({ key: k }) as Promise<void>,
    line: async (i) => {
      const l = scene.lines[i];
      const id = `${scene.id}-${i}`;
      const dur = DRY ? 0 : durations[id];
      const wait = free - now();
      if (wait > 0) await sleep(wait * 1000);
      lineStart = now();
      events.push({ id, start: lineStart, dur });
      free = lineStart + dur + GAP;
      // Captions: split into short chunks, timed by length within the line.
      const chunks = chunk(l.text);
      const total = chunks.reduce((a, c) => a + c.length, 0);
      let off = 0;
      for (const c of chunks) {
        const s = lineStart + (off / total) * dur;
        off += c.length;
        setTimeout(() => (caption = c), Math.max(0, (s - now()) * 1000));
      }
      setTimeout(() => {
        if (events.at(-1)?.id === id) caption = "";
      }, Math.max(0, (lineStart + dur + 0.25 - now()) * 1000));
    },
  };

  try {
    await scene.run(ctx);
  } catch (err) {
    live = false;
    const text = await page.locator("body").innerText().catch(() => "");
    writeFileSync(path.join(OUT, `fail-${scene.id}.txt`), `${page.url()}

${text}`);
    throw err;
  }
  // Let the last line finish, then hold briefly.
  const end = Math.max(free - GAP, now()) + (scene.tail ?? 0.8);
  while (now() < end) await sleep(50);
  live = false;
  await pump;
  const frames = await cap.stop();
  return { frames, events, duration: end, t0: cap.t0 };
}


function srtTime(s: number) {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}

function encodeScene(id: string, r: Awaited<ReturnType<typeof recordScene>>) {
  const dir = path.join(OUT, "scenes");
  mkdirSync(dir, { recursive: true });
  const fr = r.frames.filter((f) => f.t >= r.t0 - 0.5);
  if (!fr.length) throw new Error(`scene ${id}: no frames captured`);
  // Concat list: each frame lasts until the next one; the first covers from 0; the last runs to the end.
  const list: string[] = [];
  for (let i = 0; i < fr.length; i++) {
    const start = i === 0 ? 0 : fr[i].t - r.t0;
    const next = i + 1 < fr.length ? fr[i + 1].t - r.t0 : r.duration;
    list.push(`file '${fr[i].file.replace(/\\/g, "/")}'`, `duration ${Math.max(0.001, next - start).toFixed(4)}`);
  }
  list.push(`file '${fr.at(-1)!.file.replace(/\\/g, "/")}'`);
  const listFile = path.join(dir, `${id}.frames.txt`);
  writeFileSync(listFile, list.join("\n"));

  const args = ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", listFile];
  const filters: string[] = [];
  r.events.forEach((e, i) => {
    args.push("-i", path.join(audioDir, `${e.id}.wav`));
    filters.push(`[${i + 1}:a]aresample=48000,adelay=${Math.round(e.start * 1000)}:all=1[a${i}]`);
  });
  const mix = r.events.length
    ? `${filters.join(";")};${r.events.map((_, i) => `[a${i}]`).join("")}amix=inputs=${r.events.length}:normalize=0,apad,atrim=0:${r.duration.toFixed(3)}[aout]`
    : `anullsrc=r=48000:cl=stereo,atrim=0:${r.duration.toFixed(3)}[aout]`;
  args.push(
    "-filter_complex", `[0:v]scale=1920:1080:flags=lanczos:in_range=full:out_range=tv,fps=${FPS},format=yuv420p[v];${mix}`,
    "-map", "[v]", "-map", "[aout]", "-t", r.duration.toFixed(3),
    "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-threads", "2", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
    path.join(dir, `${id}.mp4`),
  );
  execFileSync(FFMPEG, args, { stdio: "inherit" });
  writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ events: r.events, duration: r.duration }));
}

async function main() {
  if (process.env.ASSEMBLE) return assemble();
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "msedge", headless: process.env.HEADED ? false : true });
  const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25, colorScheme: "light", locale: "en-IN", timezoneId: "Asia/Kolkata" });
  await context.addInitScript({ path: path.join(__dirname, "overlay.js") });
  const page = await context.newPage();

  const timeline: { scene: string; offset: number; events: { id: string; start: number; dur: number }[]; duration: number }[] = [];
  let offset = 0;
  const taken: { id: string; r: Awaited<ReturnType<typeof recordScene>> }[] = [];
  for (const s of scenes) {
    console.log(`Recording ${s.id}…`);
    const r = await recordScene(page, s);
    if (DRY) { console.log(`  ok (${r.duration.toFixed(1)} s)`); continue; }
    taken.push({ id: s.id, r });
  }
  await browser.close();
  // Encode only after the browser has closed, so Edge and x264 never hold memory at the same time.
  for (const { id, r } of taken) {
    console.log(`Encoding ${id}…`);
    encodeScene(id, r);
    timeline.push({ scene: id, offset, events: r.events, duration: r.duration });
    offset += r.duration;
  }
  const mf = path.join(__dirname, "demo-evidence.json");
  const manifest = JSON.parse(readFileSync(mf, "utf8"));
  manifest.observedDuringRecording = { ...manifest.observedDuringRecording, ...observed, recordedAt: new Date().toISOString(), deployment: BASE_URL, dryRun: DRY };
  writeFileSync(mf, JSON.stringify(manifest, null, 2) + "\n");
  if (DRY) return void console.log("Dry run passed.");
  join(timeline, offset);
}

/**
 * ASSEMBLE=1: rebuild the final video and captions from the encoded scenes in video/out/scenes (each saved with its
 * line timings), without recording. Used after re-recording a single scene.
 */
function assemble() {
  let offset = 0;
  const timeline: { scene: string; offset: number; events: { id: string; start: number; dur: number }[]; duration: number }[] = [];
  for (const s of SCENES) {
    const r = JSON.parse(readFileSync(path.join(OUT, "scenes", `${s.id}.json`), "utf8"));
    timeline.push({ scene: s.id, offset, events: r.events, duration: r.duration });
    offset += r.duration;
  }
  join(timeline, offset, SCENES, "AXIOM_OS_SNH_WD_05_Final_Demo.mp4");
}

function join(timeline: { scene: string; offset: number; events: { id: string; start: number; dur: number }[]; duration: number }[], offset: number, scenes = scenesToRun, forced?: string) {
  // Join scenes (same codecs) and write captions.srt from the logged line times.
  const concat = path.join(OUT, "scenes", "list.txt");
  writeFileSync(concat, scenes.map((s) => `file '${path.join(OUT, "scenes", `${s.id}.mp4`).replace(/\\/g, "/")}'`).join("\n"));
  const name = forced ?? process.env.OUT_NAME ?? (only.length ? `sample-${only.join("-")}.mp4` : "AXIOM_OS_SNH_WD_05_Final_Demo.mp4");
  const final = path.join(OUT, name);
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", concat, "-c:v", "copy", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", final], { stdio: "inherit" });

  let n = 0;
  const srt: string[] = [];
  for (const t of timeline) {
    const sc = scenes.find((s) => s.id === t.scene)!;
    for (const e of t.events) {
      const text = sc.lines[Number(e.id.split("-").pop())].text;
      const chunks = chunk(text);
      const total = chunks.reduce((a, c) => a + c.length, 0);
      let off = 0;
      for (const c of chunks) {
        const s = t.offset + e.start + (off / total) * e.dur;
        off += c.length;
        const en = t.offset + e.start + (off / total) * e.dur;
        srt.push(String(++n), `${srtTime(s)} --> ${srtTime(en)}`, c, "");
      }
    }
  }
  writeFileSync(final.replace(/\.mp4$/, ".srt"), srt.join("\n"));
  writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
  console.log(`\nWrote ${path.relative(ROOT, final)} (${offset.toFixed(1)} s)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
