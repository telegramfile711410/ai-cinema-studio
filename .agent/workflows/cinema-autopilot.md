---
description: Universal AI Cinema Autopilot Workflow (0-Credit Storyboard-First flow-mcp + cinema-studio-mcp Hybrid System)
---

# Universal AI Cinema Studio Autopilot Workflow

Combine **`flow-mcp`** (`flow_status`, `flow_character`, `flow_generate`, `flow_agent_images`, `flow_wait`, `flow_download`) with **`cinema-studio-mcp`** (`find_youtube_outliers`, `generate_tts_audio`, `assemble_movie_part`, `upload_youtube_draft`) for maximum credit safety and zero-cost post-production. *(If `flow-mcp` is not active, fall back to `cinema-studio-mcp:generate_flow_clip`.)*

## Language & Prompt Rules
- Confirm or ask the user for **`video_language`** (`bn`, `hi`, `en-IN`, `en-US`, `ta`, `te`, `mr`, `es`, or custom) and **`voice_gender`** (`Male` / `Female`) in Stage 1, and pass them to `generate_tts_audio` and `assemble_movie_part`.
- Explain all creative plans, credit estimates, checkpoints, and summaries in **Bengali (বাংলা)**, while writing Narration, Dialogue, Subtitles, and YouTube SEO Kit in the selected `video_language`.
- Write ALL **Image (T2I)** and **Image-to-Video (I2V)** prompts strictly in crisp, copy-ready **English**.
- **Strict Separation Rule:** NEVER insert spoken narrator voice-over or dialogue text inside any video prompt.

---

## Higgsfield-Style Camera Rigs & Genre Rulebooks
- **Camera Movements:** `Static Tripod`, `Slow Push-In`, `Pull-Back Reveal`, `Crane Rise`, `FPV Drone Dive`, `360 Bullet-Time Orbit`, `Steadicam Tracking`, `Handheld Tension`, `Anamorphic Rack Focus`.
- **Lenses:** `24mm IMAX`, `35mm/50mm Anamorphic`, `85mm Portrait`, `100mm Macro`.
- **Hindu Mythology (`golden_myth`):** Volumetric golden god-rays, flickering `diya`/firelight, celestial aura, golden/amber rim lighting on crowns/jewelry/`astras`, low-angle heroic framing, culturally authentic attire/`tilak`.
- **Hollywood Sci-Fi (`teal_amber`):** Moody teal-and-amber / cyan-tungsten rim light, volumetric fog spotlights, cockpit/HUD face bounce light, anamorphic widescreen framing, weathered metal & grounded VFX.

---

## Hybrid 0-Credit-First Production Order

1. **Stage 1–2 — Concept, Architecture & Session Check (`0` Credits):**
   - Optionally call `find_youtube_outliers`. Define Genre, Duration (`5m–120m`), Aspect Ratio (`16:9`/`9:16`), and modular ~10–12 min Part splits.
   - Call `flow_status` (`0` credits) to verify Flow login, remaining credits, and project state (or `flow_new_project`).
2. **Stage 3 — Character & World Bible Lock (`0` Credits):**
   - Lock exact facial structure, eyes, hair, attire, props. Use `flow_character` / `flow_character_edit` (`0` credits) so faces never morph across cuts.
3. **Stage 4 — Audio-First Narration (`0` Flow Credits):**
   - Call `cinema-studio-mcp:generate_tts_audio` (`video_language`, `voice_gender`, `speed: 1.12`) to measure exact `duration_sec` and lock clip count per beat.
4. **Stage 5–6 — 0-Credit Storyboard First (`Nano Banana 3`):**
   - Generate all scene still frames FIRST at **`0` credits** using `flow_generate(type: "image", model: "Nano Banana 3")` or `flow_agent_images` (with `reference_images` / `reference_previous`).
5. **Credit & Model Permission Gate (MANDATORY BEFORE VIDEO):**
   - Check remaining credits from `flow_status`, calculate `max_credits`, confirm **`x1` output mode**, recommend **`Omni 1.2 Flash` (`360p` -> free `720p` upscale)** or **`Veo 3.1 - Lite` (-> free `1080p Full HD` upscale)**, and ask the user's permission in Bengali before generating video.
6. **Stage 7 — Video Generation & Free Upscale (`flow_generate` + `flow_wait` + `flow_download`):**
   - Enforce **9-Point I2V Rule** (1 primary action per clip). Pass `first_frame` (the 0-credit image or previous `.mp4`), `chain_previous: true`, and `max_credits`.
   - Use `flow_wait` for `task_id` jobs, then `flow_download(quality: "upscaled")` (`0` credits for `720p` / `1080p`!).
7. **Stage 8 — Free Local Post-Production (`0` Credits):**
   - Call `cinema-studio-mcp:assemble_movie_part` with `burn_subtitles: true` (`Nirmala UI` Indic Unicode), `normalize_loudness: true` (`-14 LUFS`), `remove_watermark: true` (`delogo`), and `color_grade`.
   - Call `upload_youtube_draft(privacy: "private")`.
8. **Stage 9 — Single-Scene Revision:** Fix any flawed clip individually without restarting.
