"""Render narration lines with Kokoro (Apache-2.0, local). Usage: python tts.py <lines.json> <out_dir>
lines.json: [{"id": "...", "say": "...", "voice": "am_michael"}]. Prints JSON {id: seconds}."""
import json, sys, os
import numpy as np, soundfile as sf
from kokoro import KPipeline

lines = json.load(open(sys.argv[1], encoding="utf8"))
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
pipes = {}
durs = {}
for l in lines:
    v = l.get("voice", "am_michael")
    lang = l.get("lang") or ("b" if v.startswith("b") else "a")
    if lang not in pipes:
        pipes[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    chunks = [a for _, _, a in pipes[lang](l["say"], voice=v, speed=l.get("speed", 1.0))]
    audio = np.concatenate([c.numpy() if hasattr(c, "numpy") else c for c in chunks])
    sf.write(os.path.join(out, f'{l["id"]}.wav'), audio, 24000)
    durs[l["id"]] = round(len(audio) / 24000, 3)
print(json.dumps(durs))
