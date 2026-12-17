---
description: Hands-free 30s-90s Vertical 9:16 Viral Shorts Autopilot (0-Credit Storyboard-First flow-mcp + cinema-studio-mcp)
---

# Shorts Autopilot Workflow (`/shorts-autopilot`)

Execute a **30s–90s Vertical (9:16)** viral Short in any `video_language` (`bn`, `hi`, `en-IN`, `en-US`, `ta`, `te`, `mr`, `es`) and `voice_gender` (`Male` / `Female`) combining **`flow-mcp`** and **`cinema-studio-mcp`**.

## Execution Order
1. **Topic & Session Check (`0` Credits):**
   - Call `find_youtube_outliers` if no topic was supplied, and `flow_status` (`0` credits) to check remaining Flow credits.
2. **Viral Hook Script & 0-Credit Character Lock:**
   - Write a punchy script in `video_language`: **0–3s Hook** → **Fast Escalation** → **Climax/Twist** → **Loopable CTA**.
   - Create/lock 1–2 characters with `flow_character` (`0` credits) to guarantee zero face drift.
3. **Audio-First Shorts TTS (`0` Flow Credits):**
   - Call `cinema-studio-mcp:generate_tts_audio` (`video_language`, `voice_gender`, `speed: 1.15`) to measure `duration_sec` and split into snappy **4.5–6.5s** clips.
4. **0-Credit Vertical Storyboard (`Nano Banana 3`):**
   - Generate all `9:16` still images first at **`0` credits** using `flow_generate(type: "image")` with `"vertical 9:16 framing, subject centered in upper-middle safe zone leaving bottom 25% clear for captions"`.
5. **Credit & Model Permission Gate (MANDATORY BEFORE VIDEO):**
   - Show remaining Flow credits, confirm **`x1` output mode**, recommend **`Omni 1.2 Flash` (`360p` -> free `720p` upscale)** or **`Veo 3.1 - Lite` (-> free `1080p` upscale)**, and ask the user's permission in Bengali!
6. **9:16 Video Generation & Free Upscale:**
   - Run `flow_generate(type: "video", first_frame=..., chain_previous=true, max_credits=...)` + `flow_wait` + `flow_download(quality: "upscaled")` (or `cinema-studio-mcp:generate_flow_clip` fallback).
7. **1080×1920 Assembly (`0` Credits):**
   - Call `cinema-studio-mcp:assemble_movie_part` with `format: "shorts"`, `video_language`, `burn_subtitles: true` (`Nirmala UI` + 2–4 word `.srt`), `remove_watermark: true`, `normalize_loudness: true` (`-14 LUFS`), and `color_grade`.
8. **Private Draft Upload:**
   - Call `upload_youtube_draft(privacy: "private")` and summarize in **Bengali**.
