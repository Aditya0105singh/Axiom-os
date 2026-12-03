# Quality report

File: `AXIOM_OS_SNH_WD_05_Final_Demo.mp4` · 42.1 MB · measured 2026-12-03T16:26:53.993Z with ffprobe and ffmpeg ebur128.

| Check | Target | Measured | Result |
|---|---|---|---|
| Resolution | 1920×1080 | 1920×1080 | pass |
| Frame rate | 30 fps | 30/1 | pass |
| Video codec | H.264, yuv420p | h264, yuv420p | pass |
| Audio | AAC 48 kHz, ~192 kb/s | aac 48000 Hz, 168 kb/s | pass |
| Duration | ≤ 5:00 | 4:55 (295.8 s) | pass |
| Fast start | moov before mdat | yes | pass |
| Integrated loudness | −16 LUFS ±1 | -16.3 LUFS | pass |
| True peak | ≤ −1 dBTP | -1.4 dBTP | pass |

## Evidence integrity

- Every figure spoken or captioned comes from `video/demo-evidence.json`; each scene asserts the live app shows it before the take is kept (a failed assertion aborts the recording).
- Recorded on https://axiom-os-one.vercel.app at 2026-12-03T16:26:29.650Z (dry run: no).
- Observed during recording: plan `pln_0e1ae3e025fa4168`, run `run_7c8db25c8f3341a2`.
- Navigation figure (6 → 2 actions) is measured by `e2e/interactions.spec.ts`; the video shows the same two actions.
- All data is synthetic and payments use the sandbox gateway; the video says so on screen.
- Narration is an AI voice (Kokoro `am_michael`), not a person's voice.

## Scenes

- 0:00 Opening: 5.7 s, 1 narration line(s)
- 0:05 The official problem: 23.9 s, 3 narration line(s)
- 0:29 Introducing AXIOM: 16.1 s, 3 narration line(s)
- 0:45 Intent interpretation and planning: 41.1 s, 5 narration line(s)
- 1:26 Shortest workflow and IntentLens: 29.6 s, 4 narration line(s)
- 1:56 Permissions and approval: 28.6 s, 3 narration line(s)
- 2:24 Execution and failure recovery: 30.0 s, 4 narration line(s)
- 2:54 Verification and Intent Passport: 33.7 s, 4 narration line(s)
- 3:28 The official examples: 29.2 s, 3 narration line(s)
- 3:57 Engineering evaluation: 26.8 s, 3 narration line(s)
- 4:24 Beyond the challenge: 18.6 s, 3 narration line(s)
- 4:43 Closing: 12.5 s, 2 narration line(s)
