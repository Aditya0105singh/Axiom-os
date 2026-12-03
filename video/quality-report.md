# Quality report

File: `AXIOM_OS_SNH_WD_05_Final_Demo.mp4` · 51.5 MB · measured 2026-12-03T18:25:25.781Z with ffprobe and ffmpeg ebur128.

| Check | Target | Measured | Result |
|---|---|---|---|
| Resolution | 1920×1080 | 1920×1080 | pass |
| Frame rate | 30 fps | 30/1 | pass |
| Video codec | H.264, yuv420p | h264, yuv420p | pass |
| Audio | AAC 48 kHz, ~192 kb/s | aac 48000 Hz, 168 kb/s | pass |
| Duration | ≤ 5:00 | 4:53 (294.0 s) | pass |
| Fast start | moov before mdat | yes | pass |
| Integrated loudness | −16 LUFS ±1 | -16.4 LUFS | pass |
| True peak | ≤ −1 dBTP | -1.4 dBTP | pass |

## Evidence integrity

- Every figure spoken or captioned comes from `video/demo-evidence.json`; each scene asserts the live app shows it before the take is kept (a failed assertion aborts the recording).
- Recorded on https://axiom-os-one.vercel.app at 2026-12-03T18:24:56.073Z (dry run: no).
- Observed during recording: plan `pln_711c8d3298ba4a1e`, run `run_c1be4ae59aaf429b`.
- Navigation figure (6 → 2 actions) is measured by `e2e/interactions.spec.ts`; the video shows the same two actions.
- All data is synthetic and payments use the sandbox gateway; the video says so on screen.
- Narration is an AI voice (Kokoro `am_michael`), not a person's voice.

## Scenes

- 0:00 Cold open: the verified outcome: 16.8 s, 2 narration line(s)
- 0:16 The official problem: 17.5 s, 2 narration line(s)
- 0:34 Intent-based navigation: 14.6 s, 2 narration line(s)
- 0:48 Interpretation, planning and Intent Studio: 43.5 s, 5 narration line(s)
- 1:32 Shortest workflow and IntentLens: 25.2 s, 3 narration line(s)
- 1:57 Clarification and refusal: 16.8 s, 2 narration line(s)
- 2:14 Permissions and approval: 26.4 s, 3 narration line(s)
- 2:40 Execution and failure recovery: 24.9 s, 3 narration line(s)
- 3:05 Verification and Intent Passport: 33.1 s, 4 narration line(s)
- 3:38 The official examples: 32.4 s, 3 narration line(s)
- 4:11 Engineering evaluation: 27.9 s, 3 narration line(s)
- 4:39 Closing: challenge AXIOM: 14.6 s, 2 narration line(s)
