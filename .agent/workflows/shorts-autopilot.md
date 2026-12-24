---
description: Unified cinema-studio-mcp 30s-90s Vertical 9:16 Shorts Autopilot with Permission Checkpoints
---

# Unified Shorts Autopilot (`/shorts-autopilot`)

Run a fast **30s–90s Vertical (9:16)** Short using **ONLY `cinema-studio-mcp`** (`v3.1.0`).

## Execution & Permission Checkpoints (Explain in Bengali!)
1. **Research (`0` Credits):** If no topic given, call `find_youtube_outliers` and ask user to pick a topic.
2. **Fresh Plan, Character + Background Lock & Audio-First (`0` Credits):**
   - **STRICT STORY DEVELOPMENT & CAUSE-AND-EFFECT RULE:** Even in fast 30s–90s pacing, `plan_cinema_project` MUST maintain strict cause-and-effect story logic (Hook → Objective/Conflict → Rising Escalation/Twist → Climax → Resolution/Memorable Ending) with zero random twists, zero unnecessary characters, and zero repetitive scenes.
   - **SHORTS ASPECT & HOOK RULE:** Character 5-View Reference Sheets are ALWAYS `16:9`, while all Shorts scene images & videos stay strictly `9:16` with an intense **`0:00–0:03` scroll-stopping hook** (never `0:00–0:20`).
   - **POLICY-SAFE ACTION & DIEGETIC SFX:** Never use `blood/gore/kill/stab`; use `sparks`, `shockwaves`, `debris`. Keep `"the exact existing weapons already in their hands"`, Diegetic SFX ONLY (`NO background music`), and natural eye-line (`zero characters look directly at the camera`).
   - **STRICT NARRATION + DIALOGUE MIX & MULTI-ANGLE CUTS:** Mix punchy Narrator hooks with brief Character Dialogue when fitting, and alternate camera angles on every single cut (NEVER repeat the same camera angle in two consecutive clips).
   - **STRICT HIGGSFIELD CAMERA & LENS RULE:** Every `generate_flow_clip` prompt MUST specify an explicit Higgsfield virtual camera rig (`Crash Zoom`, `Snorricam`, `FPV Drone Dive`, `360 Bullet-Time Orbit`, `Crane Rise`, `Slow Push-In`, `Handheld Tension`) + cinema lens (`24mm IMAX`, `35mm Anamorphic`, `85mm Portrait`).
   - **FRESH PROMPT RULE:** Whenever creating a new video on an existing topic, ALWAYS write 100% fresh scene prompts, new Higgsfield camera angles, and new action choreography — NEVER reuse old prompts!
   - Call `plan_cinema_project` (`aspect_ratio: "9:16"`, `video_language`, `voice_gender`) defining BOTH `characters` AND `worlds` (background) in `stage3_bible`.
   - Call `generate_tts_audio` (`speed: 1.15`) to measure real seconds & compute clip count.
   - **MANDATORY 0-CREDIT REFERENCES:** ALWAYS generate BOTH **Character Reference PNG** AND **Background/World Reference PNG** first at **`0` credits** (`generate_flow_storyboard` or `flow_generate(type: "image", model: "Nano Banana 3")`) before spending any video credits!
3. **Credit & Model Permission Gate (MANDATORY):**
   - Default to **100% Google Flow (`Omni 1.2 Flash` `360p`+`720p` upscale OR `Veo 3.1 - Lite` `8s`+`1080p`, `x1` mode)** using Safe-VFX action wording (`energy burst`, `shockwave`, `sparks`) and Higgsfield Camera Rigs.
   - Show exact clip count and total credit cost, and ask the user's permission before calling `generate_flow_clip`.
4. **9:16 Video & Last-Frame Continuity:**
   - Call `generate_flow_clip` (`aspect_ratio: "9:16"`, `use_prev_last_frame: true`).
5. **1080×1920 Assembly & Draft Gate:**
   - Call `assemble_movie_part(format: "shorts", video_language, burn_subtitles: true, remove_watermark: true, normalize_loudness: true)`.
   - Show final `.mp4` path & size, then ask permission before calling `upload_youtube_draft(privacy: "private")`.

## Battle-Tested Guardrails
- **Image-First + Positive-Only:** For complex or multi-character shots, generate `0`-credit `9:16` still → visual QC → `cleanWatermarkFromImage()` → `first_frame` I2V (prevents double sparkle & role swaps). Never name unwanted items even negatively.
- **Location & State Lock:** Attach establishing frame (`extractLocationRefFrame`) as ref slot 3 to lock trees/buildings/lighting, and never revert to pre-transformation refs after a disguise or sacrifice.
- **Flow Recovery & Audio QC:** If `<flow-mobile-long-press-menu>` blocks a finished download, press `Esc` / maximize Chrome and use `flow_download` (0 credits). Keep `muteFlowOnNarration: true` and `fps=24` CFR after any speed/slow-mo adjustment.
