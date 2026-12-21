# Wan 2.1 + LTX-Video Hybrid Google Colab Bridge (Free T4 GPU Safe)

Run the 2 cells below in **Google Colab (T4 GPU — 15GB VRAM / 12.7GB RAM)** or upload [`Wan2_1_Hybrid_Bridge_Ready.ipynb`](./Wan2_1_Hybrid_Bridge_Ready.ipynb) directly to Colab.
It exposes:
- `GET /health` — returns GPU name, VRAM, and readiness status
- `POST /generate` — accepts `{ prompt, image_b64, aspect_ratio, duration_sec }` matching `bridge-server/wanAutomator.js` 100%, and returns binary `video/mp4`:
  - **I2V Mode (`image_b64` provided from Google Flow 0-credit image):** `Lightricks/LTX-Video` (`LTXImageToVideoPipeline`) with `enable_model_cpu_offload()` + `vae.enable_tiling()`
  - **T2V Mode (`image_b64` omitted):** 2-Phase low-VRAM `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` (Phase A: 4-bit `UMT5EncoderModel` encode then unload → Phase B: FP16 Transformer + FP32 tiled `AutoencoderKLWan`)

---

## Cell 1: Install Dependencies & Cloudflared

```python
!pip install -q "diffusers>=0.32.2" "transformers>=4.49.0" "accelerate>=1.3.0" ftfy imageio imageio-ffmpeg "bitsandbytes>=0.46.1" fastapi uvicorn python-multipart sentencepiece pillow pydantic
!wget -q -O /usr/local/bin/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 && chmod +x /usr/local/bin/cloudflared
```

---

## Cell 2: Mount Drive, Start Hybrid T4 API Server & Print Tunnel URL

```python
import os, io, re, gc, time, uuid, base64, shutil, tempfile, subprocess, threading
import torch
from PIL import Image
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
import uvicorn

# 1. Mount Google Drive (optional backup)
DRIVE_BACKUP_DIR = "/content/drive/MyDrive/Wan2_Videos/bridge_clips"
try:
    from google.colab import drive
    if not os.path.exists("/content/drive/MyDrive"):
        drive.mount("/content/drive")
    os.makedirs(DRIVE_BACKUP_DIR, exist_ok=True)
except Exception as e:
    print("Drive mount skipped:", e)

from diffusers import (
    LTXImageToVideoPipeline,
    WanPipeline,
    AutoencoderKLWan,
)
from diffusers.utils import export_to_video
from transformers import AutoTokenizer, T5Tokenizer, T5EncoderModel, UMT5EncoderModel, BitsAndBytesConfig

app = FastAPI(title="AI Cinema Studio Hybrid T4 Bridge")
_gpu_lock = threading.Lock()
_ACTIVE_ENGINE = None
_ACTIVE_PIPE = None

NEG_PROMPT = (
    "blurry, distorted, low quality, deformed anatomy, extra limbs, watermark, "
    "text, subtitles, static frame, overexposed, artifacts"
)

def unload_active_pipeline():
    global _ACTIVE_ENGINE, _ACTIVE_PIPE
    if _ACTIVE_PIPE is not None:
        del _ACTIVE_PIPE
        _ACTIVE_PIPE = None
    _ACTIVE_ENGINE = None
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()
        torch.cuda.ipc_collect()

def run_ltx_i2v(prompt: str, ref_img_path: str, aspect_ratio: str, duration_sec: int, out_mp4: str):
    unload_active_pipeline()
    model_id = "Lightricks/LTX-Video"
    dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16

    # Phase A: 4-bit T5-XXL prompt encode -> offload & free RAM/VRAM (safe for 12.7GB Colab RAM)
    bnb_cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_compute_dtype=torch.float16)
    tokenizer = T5Tokenizer.from_pretrained("google/t5-v1_1-xxl", use_fast=False)
    text_encoder = T5EncoderModel.from_pretrained(
        model_id, subfolder="text_encoder", quantization_config=bnb_cfg, device_map="auto"
    )
    enc_pipe = LTXImageToVideoPipeline.from_pretrained(
        model_id, tokenizer=tokenizer, text_encoder=text_encoder, transformer=None, vae=None, torch_dtype=torch.float16
    )
    with torch.no_grad():
        prompt_embeds, prompt_mask, neg_embeds, neg_mask = enc_pipe.encode_prompt(
            prompt=prompt, negative_prompt=NEG_PROMPT, do_classifier_free_guidance=True, device="cuda"
        )
        prompt_embeds = prompt_embeds.cpu()
        prompt_mask = prompt_mask.cpu()
        neg_embeds = neg_embeds.cpu()
        neg_mask = neg_mask.cpu()
    del enc_pipe, text_encoder, tokenizer
    unload_active_pipeline()

    # Phase B: Direct T4 GPU LTX Transformer + tiled VAE (no CPU swap)
    pipe = LTXImageToVideoPipeline.from_pretrained(model_id, text_encoder=None, torch_dtype=dtype).to("cuda")
    pipe.vae.enable_tiling()

    w, h = (384, 640) if aspect_ratio == "9:16" else (640, 384)
    img = Image.open(ref_img_path).convert("RGB").resize((w, h), Image.Resampling.LANCZOS)
    raw_frames = max(32, min(48, int(duration_sec * 12)))
    num_frames = ((raw_frames + 7) // 8) * 8 + 1

    video_frames = pipe(
        image=img,
        prompt_embeds=prompt_embeds.to("cuda", dtype=dtype),
        prompt_attention_mask=prompt_mask.to("cuda"),
        negative_prompt_embeds=neg_embeds.to("cuda", dtype=dtype),
        negative_prompt_attention_mask=neg_mask.to("cuda"),
        width=w,
        height=h,
        num_frames=num_frames,
        num_inference_steps=18,
        guidance_scale=3.5,
    ).frames[0]
    export_to_video(video_frames, out_mp4, fps=16)

    del pipe, prompt_embeds, prompt_mask, neg_embeds, neg_mask
    unload_active_pipeline()

def run_wan_t2v_2phase(prompt: str, aspect_ratio: str, duration_sec: int, out_mp4: str):
    unload_active_pipeline()
    model_id = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"

    # Phase A: 4-bit UMT5 prompt encode -> offload & free VRAM
    bnb_cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_compute_dtype=torch.float16)
    tokenizer = AutoTokenizer.from_pretrained(model_id, subfolder="tokenizer")
    text_encoder = UMT5EncoderModel.from_pretrained(
        model_id, subfolder="text_encoder", quantization_config=bnb_cfg, device_map="auto"
    )
    enc_pipe = WanPipeline.from_pretrained(
        model_id, tokenizer=tokenizer, text_encoder=text_encoder, transformer=None, vae=None, torch_dtype=torch.float16
    )
    with torch.no_grad():
        prompt_embeds, neg_embeds = enc_pipe.encode_prompt(
            prompt=prompt, negative_prompt=NEG_PROMPT, do_classifier_free_guidance=True, device="cuda"
        )
        prompt_embeds = prompt_embeds.cpu()
        neg_embeds = neg_embeds.cpu()
    del enc_pipe, text_encoder, tokenizer
    unload_active_pipeline()

    # Phase B: Direct T4 GPU FP16 Transformer + FP32 tiled AutoencoderKLWan (5x faster, no CPU swap)
    w, h = (384, 640) if aspect_ratio == "9:16" else (640, 384)
    raw_frames = max(32, min(48, int(duration_sec * 12)))
    num_frames = (raw_frames // 4) * 4 + 1

    vae = AutoencoderKLWan.from_pretrained(model_id, subfolder="vae", torch_dtype=torch.float32)
    vae.enable_tiling()
    pipe = WanPipeline.from_pretrained(
        model_id, text_encoder=None, vae=vae, torch_dtype=torch.float16
    ).to("cuda")

    video_frames = pipe(
        prompt_embeds=prompt_embeds.to("cuda", dtype=torch.float16),
        negative_prompt_embeds=neg_embeds.to("cuda", dtype=torch.float16),
        height=h,
        width=w,
        num_frames=num_frames,
        guidance_scale=5.0,
        num_inference_steps=18,
    ).frames[0]
    export_to_video(video_frames, out_mp4, fps=16)

    del pipe, vae, prompt_embeds, neg_embeds
    unload_active_pipeline()

class GenReq(BaseModel):
    prompt: str
    image_b64: str | None = None
    aspect_ratio: str = "16:9"
    duration_sec: int = 5

_JOBS = {}

def _run_job(job_id: str, req: GenReq):
    ref_img_path = None
    out_mp4 = os.path.join(tempfile.gettempdir(), f"wan_job_{job_id}.mp4")
    try:
        _JOBS[job_id]["status"] = "running"
        if req.image_b64:
            img = Image.open(io.BytesIO(base64.b64decode(req.image_b64))).convert("RGB")
            ref_img_path = os.path.join(tempfile.gettempdir(), f"wan_ref_{job_id}.png")
            img.save(ref_img_path)

        with _gpu_lock:
            if ref_img_path:
                run_ltx_i2v(req.prompt, ref_img_path, req.aspect_ratio, req.duration_sec, out_mp4)
            else:
                run_wan_t2v_2phase(req.prompt, req.aspect_ratio, req.duration_sec, out_mp4)

        if os.path.exists("/content/drive/MyDrive"):
            os.makedirs(DRIVE_BACKUP_DIR, exist_ok=True)
            shutil.copy2(out_mp4, os.path.join(DRIVE_BACKUP_DIR, f"clip_{int(time.time())}.mp4"))

        _JOBS[job_id]["video_path"] = out_mp4
        _JOBS[job_id]["status"] = "done"
    except Exception as e:
        unload_active_pipeline()
        _JOBS[job_id]["status"] = "failed"
        _JOBS[job_id]["error"] = str(e)
    finally:
        if ref_img_path and os.path.exists(ref_img_path):
            os.remove(ref_img_path)

@app.get("/health")
def health():
    gpu_name = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
    vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024**3), 2) if torch.cuda.is_available() else 0
    return {"status": "ready", "gpu": gpu_name, "vram_gb": vram_gb, "active_engine": _ACTIVE_ENGINE, "async": True}

@app.post("/submit")
def submit_job(req: GenReq):
    job_id = uuid.uuid4().hex[:10]
    _JOBS[job_id] = {"status": "queued", "video_path": None, "error": None}
    threading.Thread(target=_run_job, args=(job_id, req), daemon=True).start()
    return {"job_id": job_id, "status": "queued"}

@app.get("/status/{job_id}")
def job_status(job_id: str):
    job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"job_id": job_id, "status": job["status"], "error": job["error"]}

@app.get("/download/{job_id}")
def download_job(job_id: str):
    job = _JOBS.get(job_id)
    if not job or job["status"] != "done" or not job["video_path"] or not os.path.exists(job["video_path"]):
        raise HTTPException(status_code=404, detail="Video not ready")
    with open(job["video_path"], "rb") as f:
        data = f.read()
    os.remove(job["video_path"])
    _JOBS.pop(job_id, None)
    return Response(content=data, media_type="video/mp4")

threading.Thread(target=lambda: uvicorn.run(app, host="0.0.0.0", port=7860, log_level="warning"), daemon=True).start()
proc = subprocess.Popen(
    ["/usr/local/bin/cloudflared", "tunnel", "--url", "http://localhost:7860"],
    stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
)
for line in proc.stdout:
    m = re.search(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com", line)
    if m:
        print("\n✅ COPY THIS WAN 2.1 COLAB URL INTO AI CINEMA STUDIO:\n", m.group(0))
        break
```
