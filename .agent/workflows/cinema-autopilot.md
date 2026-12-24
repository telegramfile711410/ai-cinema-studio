---
description: Unified cinema-studio-mcp 9-Stage Autopilot Workflow with Permission Checkpoints
---

# Unified Cinema Studio Autopilot (`/cinema-autopilot`)

Run the complete end-to-end pipeline using **ONLY `cinema-studio-mcp`** (`v3.1.0` — auto-detects Chrome CDP on `9333` or `9222` so there are zero multi-MCP conflicts).

## Mandatory 4 Permission Gates (Ask in Bengali!)
1. **Permission Gate 1 (Topic Selection):** Call `find_youtube_outliers` → show top 10 viral topics & ask the user to confirm or pick a topic.
2. **Permission Gate 2 (Stage 3 Character + Background Ref & Audio Lock — `0` Credits):**
   - **STRICT 13-POINT STORY DEVELOPMENT RULE:** Stage 2 architecture MUST strictly follow the 13-Point Core Story Development structure (Hook → Character Intro → Main Objective → Central Conflict → Emotional Connection → Rising Tension → Obstacles & Danger → Character Development → Unexpected Twists → Major Revelation → Climax → Emotional Resolution → Memorable Ending) with strict cause-and-effect continuity (no random twists, unnecessary characters, repetitive scenes, or unexplained events).
   - **STRICT 5-VIEW CHARACTER SHEET (`16:9`):** Character Turnaround Reference Sheets are ALWAYS `16:9` (Front, Back, Left, Right, Extreme Close-Up) with a 2-line Fixed Costume/Weapon Lock. Full Movie hooks target intense `0:00–0:20` openings + episodic cliffhangers.
   - **POLICY-SAFE ACTION, DIEGETIC SFX & CONTINUITY:** Never use `blood/gore/kill/stab`; use `armor-plate sparks`, `golden/plasma shockwaves`, `debris`. Use Anticipation Pose in Start Images, `"the exact existing weapons already in their hands"` + `"Exact visual continuity from the provided starting image..."` in I2V, Start/End pairs (`X.1a -> X.1b`) for transformations, Diegetic SFX ONLY (`NO background music`), and natural eye-line (`zero characters look directly at the camera`).
   - **STRICT NARRATION + DIALOGUE MIX:** Blend dramatic **Narrator** beats with distinct **Character Dialogue** voices in Audio-First generation (never a flat single-voice monologue).
   - **STRICT MULTI-SHOT & MULTI-ANGLE BLUEPRINT:** The AI Director freely plans 3–5+ varied shots per dramatic scene (Wide Establishing → Medium Tracking → Over-The-Shoulder Tension → Hero Close-Up/Action → Pull-Back Exit). NEVER repeat the same camera angle in two consecutive clips!
   - **STRICT HIGGSFIELD CAMERA & LENS RULE:** Every single `generate_flow_clip` prompt MUST specify an explicit Higgsfield virtual camera rig (`Crash Zoom`, `Snorricam Body-Mount`, `Dolly Zoom`, `FPV Drone Dive`, `360 Bullet-Time Orbit`, `Crane Rise`, `Slow Push-In`, `Handheld Tension`, `Anamorphic Rack Focus`) + optical lens (`24mm IMAX`, `35mm/50mm Anamorphic`, `85mm Portrait`).
   - **FRESH PROMPT RULE:** Never reuse old prompts when asked for a new video; always generate fresh Higgsfield camera angles & choreography.
   - Run `plan_cinema_project` (Stages 1–9 with BOTH `characters` and `worlds` in `stage3_bible`), `generate_tts_audio` (`video_language`, `voice_gender`), and **mandatory `0`-credit Character + Background Reference PNGs** (`generate_flow_storyboard` / `Nano Banana 3`) → show them and ask approval to lock.
3. **Permission Gate 3 (Before Flow Video Credits):**
   - Default to **100% Google Flow (`Omni 1.2 Flash` `360p`+`720p` upscale OR `Veo 3.1 - Lite` `8s`+`1080p`, `x1` credit-saver mode)** with Safe-VFX action wording (`energy burst`, `golden shockwave`, `ember blast` instead of gore/blood so Flow never triggers violence cuts).
   - Show total clip count and exact credit cost → ask user permission before calling `generate_flow_clip`.
4. **Permission Gate 4 (Before YouTube Draft Upload):** Run `assemble_movie_part` (`-14 LUFS`, `remove_watermark`, `Nirmala UI` subtitles, `color_grade`), show final `.mp4` path/duration/size → ask permission before calling `upload_youtube_draft(privacy: "private")`.

## Battle-Tested Continuity, Audio & Fast-Fix Guardrails
- **Image-First + Positive-Only Prompting:** On multi-character offerings, transformations, or sacred-head shots, NEVER jump straight to T2V with 2 ambiguous refs. Generate `0`-credit stills FIRST → visually verify exact face, tilak, count & framing → clean sparkle with `cleanWatermarkFromImage()` BEFORE passing as `first_frame` (prevents double sparkle!). Never write `"NO <object>"` phrases — describe only what IS in frame.
- **Location Continuity Lock:** Extract a clean establishing frame (`extractLocationRefFrame()`) from the first clip of a location and attach as `reference_images` slot 3 on follow-up shots so trees, bells, cloth, and lighting match pixel-for-pixel.
- **Post-Transformation State Lock:** After any disguise or sacrifice (e.g., Sheesh Dan or Brahmin form), lock a dedicated variant ref (`CHAR_XXB`) for ALL subsequent scenes (never revert to the full-body/old-outfit ref!).
- **No Long `chain_previous` Batches:** Keep long scene batches independent using `first_frame` / `reference_images` so one failure never cascade-fails the queue.
- **Per-Shot Audio Parity & QC:** Inspect contact strips + `volumedetect` (`-20..-25 dB` dialogue); keep `muteFlowOnNarration: true` so raw Flow audio never bleeds English into narration shots. All slow-mo (`setpts=PTS/spd`) MUST keep `,fps=24` CFR!
- **Flow Backdrop Recovery (0 Extra Credits):** If Playwright clicks fail with `<flow-mobile-long-press-menu>` after a clip finishes rendering, press `Esc` / maximize Chrome and call `flow_download` — NEVER regenerate a finished asset.
- **Fast 1080p Patch-Splice (Saves ~33 Min GPU):** When fixing 1–3 shots after full `1080p` upscale, call `packPatchClips()` → upscale ONLY the tiny patch on Kaggle `Real-ESRGAN` (`~3.5 min`) → `spliceMasterClips()` into the existing `1080p` master + run `blackdetect` check!
