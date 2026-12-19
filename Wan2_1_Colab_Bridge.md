# Wan 2.1 Google Colab Bridge Cell (For AI Cinema Studio Hybrid Mode)

Add this **1 cell** at the bottom of your `Wan2_1_Colab.ipynb` notebook and run it.
It starts a lightweight FastAPI server on port `7860` and prints a live `https://xxxx.trycloudflare.com` URL.
Paste that URL into **AI Cinema Studio → Autopilot / Shorts Studio → Wan 2.1 Colab URL** (or set `WAN_COLAB_URL` in `bridge-server/.env`).

```python
# === AI CINEMA STUDIO: WAN 2.1 COLAB API BRIDGE ===
!pip install -q fastapi uvicorn pillow pydantic
!wget -q -O /usr/local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 && chmod +x /usr/local/bin/cloudflared

import base64, io, subprocess, threading, time, re, tempfile, os
from fastapi import FastAPI
from fastapi.responses import Response
from pydantic import BaseModel
from PIL import Image
import uvicorn

app = FastAPI()

class GenReq(BaseModel):
    prompt: str
    image_b64: str | None = None
    aspect_ratio: str = "16:9"
    duration_sec: int = 5

@app.post("/generate")
def generate_video(req: GenReq):
    # Decode Flow 0-credit reference image if provided
    ref_img_path = None
    if req.image_b64:
        img = Image.open(io.BytesIO(base64.b64decode(req.image_b64))).convert("RGB")
        ref_img_path = tempfile.mktemp(suffix=".png")
        img.save(ref_img_path)

    out_mp4 = tempfile.mktemp(suffix=".mp4")
    # TODO: Wire your loaded Wan 2.1 pipeline / generate.py function here:
    # Example (replace `run_wan_pipeline` with your notebook's loaded model call):
    # run_wan_pipeline(prompt=req.prompt, image_path=ref_img_path, aspect_ratio=req.aspect_ratio, out_path=out_mp4)
    raise NotImplementedError("Connect your notebook's Wan 2.1 generate function to out_mp4")

    with open(out_mp4, "rb") as f:
        data = f.read()
    return Response(content=data, media_type="video/mp4")

threading.Thread(target=lambda: uvicorn.run(app, host="0.0.0.0", port=7860, log_level="warning"), daemon=True).start()
proc = subprocess.Popen(["/usr/local/bin/cloudflared", "tunnel", "--url", "http://localhost:7860"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
for line in proc.stdout:
    m = re.search(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com", line)
    if m:
        print("\n✅ COPY THIS WAN 2.1 COLAB URL INTO AI CINEMA STUDIO:\n", m.group(0))
        break
```
