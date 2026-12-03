# Quality report

File: `AXIOM_OS_SNH_WD_05_Final_Demo.mp4` · 54.6 MB · measured 2026-12-03T22:46:49.888Z with ffprobe and ffmpeg ebur128.

| Check | Target | Measured | Result |
|---|---|---|---|
| Resolution | 1920×1080 | 1920×1080 | pass |
| Frame rate | 30 fps | 30/1 | pass |
| Video codec | H.264, yuv420p | h264, yuv420p | pass |
| Audio | AAC 48 kHz, ~192 kb/s | aac 48000 Hz, 161 kb/s | pass |
| Duration | ≤ 5:00 | 4:57 (297.6 s) | pass |
| Fast start | moov before mdat | yes | pass |
| Integrated loudness | −16 LUFS ±1 | -16.3 LUFS | pass |
| True peak | ≤ −1 dBTP | -1.4 dBTP | pass |

## Evidence integrity

- Every figure spoken or captioned comes from `video/demo-evidence.json`; each scene asserts the live app shows it before the take is kept (a failed assertion aborts the recording).
- Recorded on https://axiom-os-one.vercel.app at 2026-12-03T22:32:33.328Z (dry run: no).
- Observed during recording: plan `pln_cf293686977f47e4`, run `run_bb02f374f9ea4993`.
- Navigation figure (6 → 2 actions) is measured by `e2e/interactions.spec.ts`; the video shows the same two actions.
- All data is synthetic and payments use the sandbox gateway; the video says so on screen.
- Narration is an AI voice (Kokoro `am_michael`), not a person's voice.

## Scenes

- 0:00 The everyday problem: 22.1 s, 4 narration line(s)
- 0:22 The official challenge and how AXIOM works: 15.7 s, 2 narration line(s)
- 0:37 The business scenario: 20.0 s, 3 narration line(s)
- 0:57 Understand and plan: 30.0 s, 4 narration line(s)
- 1:27 No wasted work, and what-if planning: 26.0 s, 4 narration line(s)
- 1:53 Unclear or unsafe requests: 15.4 s, 2 narration line(s)
- 2:09 Permission and approval: 24.6 s, 3 narration line(s)
- 2:33 Doing the work, and recovering from failure: 23.5 s, 3 narration line(s)
- 2:57 Proving the result: 31.1 s, 4 narration line(s)
- 3:28 The three official examples: 31.7 s, 3 narration line(s)
- 3:59 The complete application: 16.3 s, 2 narration line(s)
- 4:16 Engineering evidence: 26.1 s, 3 narration line(s)
- 4:42 Closing: try it yourself: 15.2 s, 2 narration line(s)
