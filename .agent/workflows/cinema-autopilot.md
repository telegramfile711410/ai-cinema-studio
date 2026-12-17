---
description: Unified cinema-studio-mcp 9-Stage Autopilot Workflow with Permission Checkpoints
---

# Unified Cinema Studio Autopilot (`/cinema-autopilot`)

Run the complete end-to-end pipeline using **ONLY `cinema-studio-mcp`** (`v3.1.0` — auto-detects Chrome CDP on `9333` or `9222` so there are zero multi-MCP conflicts).

## Mandatory 4 Permission Gates (Ask in Bengali!)
1. **Permission Gate 1 (Topic Selection):** Call `find_youtube_outliers` → show top 10 viral topics & ask the user to confirm or pick a topic.
2. **Permission Gate 2 (Stage 3 Character + Background Ref & Audio Lock — `0` Credits):**
   - **FRESH PROMPT RULE:** Never reuse old prompts when asked for a new video; always generate fresh Higgsfield camera angles & choreography.
   - Run `plan_cinema_project` (Stages 1–9 with BOTH `characters` and `worlds` in `stage3_bible`), `generate_tts_audio` (`video_language`, `voice_gender`), and **mandatory `0`-credit Character + Background Reference PNGs** (`generate_flow_storyboard` / `Nano Banana 3`) → show them and ask approval to lock.
3. **Permission Gate 3 (Before Flow Video Credits):** Show total clip count, **`x1` credit-saver mode**, and recommended model (`Omni 1.2 Flash` `360p`/`720p` or `Veo 3.1 - Lite` `8s`) → ask permission before calling `generate_flow_clip`.
4. **Permission Gate 4 (Before YouTube Draft Upload):** Run `assemble_movie_part` (`-14 LUFS`, `remove_watermark`, `Nirmala UI` subtitles, `color_grade`), show final `.mp4` path/duration/size → ask permission before calling `upload_youtube_draft(privacy: "private")`.
