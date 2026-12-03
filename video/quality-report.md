# Quality report

File: `AXIOM_OS_SNH_WD_05_Final_Demo.mp4` · 54.2 MB · measured 2026-12-03T19:10:28.896Z with ffprobe and ffmpeg ebur128.

| Check | Target | Measured | Result |
|---|---|---|---|
| Resolution | 1920×1080 | 1920×1080 | pass |
| Frame rate | 30 fps | 30/1 | pass |
| Video codec | H.264, yuv420p | h264, yuv420p | pass |
| Audio | AAC 48 kHz, ~192 kb/s | aac 48000 Hz, 159 kb/s | pass |
| Duration | ≤ 5:00 | 4:57 (297.1 s) | pass |
| Fast start | moov before mdat | yes | pass |
| Integrated loudness | −16 LUFS ±1 | -16.3 LUFS | pass |
| True peak | ≤ −1 dBTP | -1.4 dBTP | pass |

## Evidence integrity

- Every figure spoken or captioned comes from `video/demo-evidence.json`; each scene asserts the live app shows it before the take is kept (a failed assertion aborts the recording).
- Recorded on https://axiom-os-one.vercel.app at 2026-12-03T19:09:55.015Z (dry run: no).
- Observed during recording: plan `pln_fe487c5e77da428d`, run `run_2c04df857071493b`.
- Navigation figure (6 → 2 actions) is measured by `e2e/interactions.spec.ts`; the video shows the same two actions.
- All data is synthetic and payments use the sandbox gateway; the video says so on screen.
- Narration is an AI voice (Kokoro `am_michael`), not a person's voice.

## Scenes

- 0:00 The everyday problem: 21.8 s, 4 narration line(s)
- 0:21 The official challenge and how AXIOM works: 19.1 s, 2 narration line(s)
- 0:40 The business scenario: 20.4 s, 3 narration line(s)
- 1:01 Understand and plan: 34.0 s, 4 narration line(s)
- 1:35 No wasted work, and what-if planning: 27.9 s, 4 narration line(s)
- 2:03 Unclear or unsafe requests: 16.0 s, 2 narration line(s)
- 2:19 Permission and approval: 24.9 s, 3 narration line(s)
- 2:44 Doing the work, and recovering from failure: 25.0 s, 3 narration line(s)
- 3:09 Proving the result: 32.0 s, 4 narration line(s)
- 3:41 The three official examples: 31.7 s, 3 narration line(s)
- 4:12 Engineering evidence: 27.0 s, 3 narration line(s)
- 4:39 Closing: try it yourself: 16.9 s, 2 narration line(s)
