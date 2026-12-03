/**
 * After a recording: writes the video deliverables from what was actually recorded and measured.
 *
 *   npx tsx video/report.ts
 *
 * Reads video/out/timeline.json (line start times logged while recording), the scenes, the evidence manifest and
 * the final MP4, then writes into video/: narration.md, storyboard.md, requirement-timestamps.md, captions.srt,
 * quality-report.md and thumbnail.png. Every number in quality-report.md is measured here with ffprobe/ffmpeg.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SCENES, VOICE } from "./scenes";

const DIR = __dirname;
const OUT = path.join(DIR, "out");
const NAME = "AXIOM_OS_SNH_WD_05_Final_Demo";
const MP4 = path.join(OUT, `${NAME}.mp4`);
const FFMPEG = process.env.FFMPEG ?? "ffmpeg";
const FFPROBE = process.env.FFPROBE ?? "ffprobe";

type T = { scene: string; offset: number; events: { id: string; start: number; dur: number }[]; duration: number };
const timeline: T[] = JSON.parse(readFileSync(path.join(OUT, "timeline.json"), "utf8"));
const manifest = JSON.parse(readFileSync(path.join(DIR, "demo-evidence.json"), "utf8"));
const byId = Object.fromEntries(SCENES.map((s) => [s.id, s]));
const ts = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The nine SNH-WD-05 requirements, and which scene requirement tags demonstrate each. */
const OFFICIAL: [string, string[]][] = [
  ["1. Intent interpretation", ["Intent interpretation"]],
  ["2. Convert intent into executable actions", ["Convert intent into actions"]],
  ["3. Permission validation", ["Permission validation"]],
  ["4. Workflow construction (shortest valid)", ["Workflow construction", "Shortest valid workflow"]],
  ["5. Execute permitted actions", ["Execute permitted actions"]],
  ["6. Detect failures", ["Detect failures"]],
  ["7. Recover or request clarification", ["Recover or request clarification", "Clarification"]],
  ["8. Auditable action trail", ["Auditable action trail"]],
  ["9. State verification", ["State verification"]],
  ["Official examples (products, payment, report)", ["Official examples with context"]],
  ["Evaluation (benchmark, red-team)", ["Evaluation"]],
];

// ---------- narration.md ----------
const narration = [`# Narration`, ``, `Voice: Kokoro \`${VOICE}\` (AI-generated, local). Captions show \`text\`; the narrator reads the same words, spelled for the voice. Times are from the recording.`, ``];
for (const t of timeline) {
  const s = byId[t.scene];
  narration.push(`## ${ts(t.offset)} · ${s.title} (\`${s.id}\`)`, ``);
  for (const e of t.events) narration.push(`- **${ts(t.offset + e.start)}** ${s.lines[Number(e.id.split("-").pop())].text}`);
  if (!t.events.length) narration.push(`- (no narration)`);
  narration.push(``);
}
writeFileSync(path.join(DIR, "narration.md"), narration.join("\n"));

// ---------- storyboard.md ----------
const sb = [`# Storyboard`, ``, `Recorded by \`video/record.ts\` on ${manifest.observedDuringRecording?.deployment ?? manifest.deployment}; each scene asserts what it shows before the take is kept.`, ``, `| # | Time | Length | Scene | Requirements shown |`, `|---|---|---|---|---|`];
timeline.forEach((t, i) => {
  const s = byId[t.scene];
  sb.push(`| ${i + 1} | ${ts(t.offset)} | ${t.duration.toFixed(1)} s | ${s.title} | ${s.reqs.join(", ") || "—"} |`);
});
writeFileSync(path.join(DIR, "storyboard.md"), sb.join("\n") + "\n");

// ---------- requirement-timestamps.md ----------
const rq = [`# Requirement timestamps`, ``, `Where each SNH-WD-05 requirement is demonstrated in \`${NAME}.mp4\`.`, ``, `| Requirement | Timestamp | Scene |`, `|---|---|---|`];
for (const [label, tags] of OFFICIAL) {
  const hits = timeline.filter((t) => byId[t.scene].reqs.some((r) => tags.includes(r)));
  rq.push(`| ${label} | ${hits.map((t) => ts(t.offset)).join(", ") || "—"} | ${hits.map((t) => byId[t.scene].title).join("; ") || "—"} |`);
}
writeFileSync(path.join(DIR, "requirement-timestamps.md"), rq.join("\n") + "\n");

// ---------- captions + thumbnail ----------
copyFileSync(path.join(OUT, `${NAME}.srt`), path.join(DIR, "captions.srt"));
const howItWorks = timeline.find((t) => t.scene === "s02-challenge");
const thumbAt = howItWorks ? howItWorks.offset + howItWorks.duration - 1.5 : 2;
execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", "-ss", String(thumbAt), "-i", MP4, "-frames:v", "1", path.join(DIR, "thumbnail.png")]);

// ---------- quality-report.md (measured) ----------
const probe = JSON.parse(execFileSync(FFPROBE, ["-v", "error", "-show_streams", "-show_format", "-of", "json", MP4]).toString());
const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === "video");
const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
const dur = Number(probe.format.duration);
const head = readFileSync(MP4).subarray(0, 64 * 1024).toString("latin1");
const faststart = head.indexOf("moov") >= 0 && (head.indexOf("mdat") < 0 || head.indexOf("moov") < head.indexOf("mdat"));
const q = (ok: boolean) => (ok ? "pass" : "**FAIL**");
const rows: [string, string, string, boolean][] = [
  ["Resolution", "1920×1080", `${v.width}×${v.height}`, v.width === 1920 && v.height === 1080],
  ["Frame rate", "30 fps", v.r_frame_rate, v.r_frame_rate === "30/1"],
  ["Video codec", "H.264, yuv420p", `${v.codec_name}, ${v.pix_fmt}`, v.codec_name === "h264" && v.pix_fmt === "yuv420p"],
  ["Audio", "AAC 48 kHz, ~192 kb/s", `${a.codec_name} ${a.sample_rate} Hz, ${Math.round(Number(a.bit_rate) / 1000)} kb/s`, a.codec_name === "aac"],
  ["Duration", "≤ 5:00", `${ts(dur)} (${dur.toFixed(1)} s)`, dur <= 300],
  ["Fast start", "moov before mdat", faststart ? "yes" : "no", faststart],
];
const lufsText = String(spawnSync(FFMPEG, ["-hide_banner", "-nostats", "-i", MP4, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr);
const I = Number(/I:\s+(-?[\d.]+) LUFS/.exec(lufsText.split("Summary:").pop() ?? "")?.[1]);
const TP = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(lufsText.split("Summary:").pop() ?? "")?.[1]);
rows.push(["Integrated loudness", "−16 LUFS ±1", `${I} LUFS`, Math.abs(I + 16) <= 1]);
rows.push(["True peak", "≤ −1 dBTP", `${TP} dBTP`, TP <= -1]);

const obs = manifest.observedDuringRecording ?? {};
const qr = [
  `# Quality report`,
  ``,
  `File: \`${NAME}.mp4\` · ${(statSync(MP4).size / 1e6).toFixed(1)} MB · measured ${new Date().toISOString()} with ffprobe and ffmpeg ebur128.`,
  ``,
  `| Check | Target | Measured | Result |`,
  `|---|---|---|---|`,
  ...rows.map(([k, t, m, ok]) => `| ${k} | ${t} | ${m} | ${q(ok)} |`),
  ``,
  `## Evidence integrity`,
  ``,
  `- Every figure spoken or captioned comes from \`video/demo-evidence.json\`; each scene asserts the live app shows it before the take is kept (a failed assertion aborts the recording).`,
  `- Recorded on ${obs.deployment ?? "?"} at ${obs.recordedAt ?? "?"} (dry run: ${obs.dryRun ? "yes" : "no"}).`,
  `- Observed during recording: plan \`${obs.planId ?? "?"}\`, run \`${String(obs.runHref ?? "?").split("/").pop()}\`.`,
  `- Navigation figure (${manifest.navigation.manualActions} → ${manifest.navigation.axiomActions} actions) is measured by \`e2e/interactions.spec.ts\`; the video shows the same two actions.`,
  `- All data is synthetic and payments use the sandbox gateway; the video says so on screen.`,
  `- Narration is an AI voice (Kokoro \`${VOICE}\`), not a person's voice.`,
  ``,
  `## Scenes`,
  ``,
  ...timeline.map((t) => `- ${ts(t.offset)} ${byId[t.scene].title}: ${t.duration.toFixed(1)} s, ${t.events.length} narration line(s)`),
  ``,
];
writeFileSync(path.join(DIR, "quality-report.md"), qr.join("\n"));
console.log(rows.map(([k, , m, ok]) => `${ok ? "ok  " : "FAIL"} ${k}: ${m}`).join("\n"));
