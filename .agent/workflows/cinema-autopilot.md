---
description: Unified cinema-studio-mcp 9-Stage Autopilot Workflow with Permission Checkpoints
---

# Unified Cinema Studio Autopilot (`/cinema-autopilot`)

Run the complete end-to-end pipeline using **ONLY `cinema-studio-mcp`** (`v3.1.0` — auto-detects Chrome CDP on `9333` or `9222` so there are zero multi-MCP conflicts).

## Mandatory 4 Permission Gates (Ask in Bengali!)
1. **Permission Gate 1 (Topic Selection):** Call `find_youtube_outliers` → show top 10 viral topics & ask the user to confirm or pick a topic.
2. **Permission Gate 2 (Stage 3 Character + Background Ref & Audio Lock — `0` Credits):**
   - **STRICT 13-POINT STORY DEVELOPMENT RULE:** Stage 2 architecture MUST strictly follow the 13-Point Core Story Development structure (Hook → Character Intro → Main Objective → Central Conflict → Emotional Connection → Rising Tension → Obstacles & Danger → Character Development → Unexpected Twists → Major Revelation → Climax → Emotional Resolution → Memorable Ending) with strict cause-and-effect continuity (no random twists, unnecessary characters, repetitive scenes, or unexplained events).
   - **STRICT HIGGSFIELD CAMERA & LENS RULE:** Every single `generate_flow_clip` prompt MUST specify an explicit Higgsfield virtual camera rig (`Crash Zoom`, `Snorricam Body-Mount`, `Dolly Zoom`, `FPV Drone Dive`, `360 Bullet-Time Orbit`, `Crane Rise`, `Slow Push-In`, `Handheld Tension`, `Anamorphic Rack Focus`) + optical lens (`24mm IMAX`, `35mm/50mm Anamorphic`, `85mm Portrait`).
   - **FRESH PROMPT RULE:** Never reuse old prompts when asked for a new video; always generate fresh Higgsfield camera angles & choreography.
   - Run `plan_cinema_project` (Stages 1–9 with BOTH `characters` and `worlds` in `stage3_bible`), `generate_tts_audio` (`video_language`, `voice_gender`), and **mandatory `0`-credit Character + Background Reference PNGs** (`generate_flow_storyboard` / `Nano Banana 3`) → show them and ask approval to lock.
3. **Permission Gate 3 (Before Flow/Wan Video Credits):**
   - Call `classify_video_engines` (`auto_hybrid` | `wan_only` | `flow_only`) → show which scenes stay on **Google Flow** (hero/character shots, exact `x1` credit cost) vs which heavy action/combat scenes route to **Wan 2.1 Colab (`0` credits, no violence filter)**.
   - Ask the user to confirm the engine split (`Auto Hybrid`, `100% Wan 2.1 Free`, or `100% Flow`) and model (`Omni 1.2 Flash` or `Veo 3.1 - Lite`) before generating any video clips.
4. **Permission Gate 4 (Before YouTube Draft Upload):** Run `assemble_movie_part` (`-14 LUFS`, `remove_watermark`, `Nirmala UI` subtitles, `color_grade`), show final `.mp4` path/duration/size → ask permission before calling `upload_youtube_draft(privacy: "private")`.
