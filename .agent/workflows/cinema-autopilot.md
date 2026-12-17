---
description: Universal AI Cinema Autopilot Workflow (5m-120m Films, Audio-First Sync, Higgsfield Camera Rigs, 9-Stage Gates & cinema-studio-mcp)
---

# Universal AI Cinema Studio Autopilot Workflow

Use the `cinema-studio-mcp` tools (`find_youtube_outliers`, `generate_tts_audio`, `generate_flow_clip`, `extract_last_frame`, `assemble_movie_part`, `upload_youtube_draft`) in strict order.

## Language & Prompt Rules
- Confirm or ask the user for **`video_language`** (`bn`, `hi`, `en-IN`, `en-US`, `ta`, `te`, `mr`, `es`, or custom) and **`voice_gender`** (`Male` / `Female`) in Stage 1, and pass them to `generate_tts_audio` and `assemble_movie_part`.
- Explain all creative plans, checkpoints, and summaries to the user in **Bengali (বাংলা)**, while writing Narration, Dialogue, Subtitles, and YouTube SEO Kit in the selected `video_language`.
- Write ALL **Image (T2I)** and **Image-to-Video (I2V)** prompts strictly in crisp, copy-ready **English**.
- **Strict Separation Rule:** NEVER insert spoken narrator voice-over or dialogue text inside any `generate_flow_clip` video prompt.

---

## Higgsfield-Style Camera Rigs & Genre Rulebooks (Auto-Injected)
- **Camera Movements:** `Static Tripod`, `Slow Push-In`, `Pull-Back Reveal`, `Crane Rise`, `FPV Drone Dive`, `360 Bullet-Time Orbit`, `Steadicam Tracking`, `Handheld Tension`, `Anamorphic Rack Focus`.
- **Lenses:** `24mm IMAX`, `35mm/50mm Anamorphic`, `85mm Portrait`, `100mm Macro`.
- **Hindu Mythology (`color_grade: "golden_myth"`):** Volumetric golden god-rays, flickering `diya`/firelight, celestial divine aura, golden/amber rim lighting on crowns/jewelry/`astras`, low-angle heroic framing, culturally authentic attire/`tilak`.
- **Hollywood Sci-Fi (`color_grade: "teal_amber"`):** Moody teal-and-amber / cyan-tungsten industrial rim light, volumetric fog spotlights, cockpit/HUD face bounce light, anamorphic widescreen framing, weathered metal & realistic VFX (avoid plastic look or cheap CGI).
- **Other Presets:** Epic Fantasy, Emotional Drama, Horror/Thriller (`noir`), Historical/Documentary, 2D Ghibli (`ghibli_warm`), 3D Animated.

---

## 9-Stage Gated Production Order

1. **Stage 1 — Concept & Config:** Define Genre, Duration (`5m–120m`), Aspect Ratio (`16:9` / `9:16`), Title, Logline, Hook, Conflict. Optionally call `find_youtube_outliers` first.
2. **Stage 2 — Full Story Architecture:** Cause-and-effect plot, character arcs, twists, climax, resolution, and modular **~10–12 min Part/Act** splits for long movies.
3. **Stage 3 — Character, Creature & World Bible (LOCKABLE):** Lock exact facial structure, eyes, hair, attire, props, and absolute PNG paths (`ref_images`).
   - **No Face Change Rule:** Always pass locked reference PNGs into `generate_flow_clip` (`ref_images`) and preserve facial identity across every clip.
   - **Approval & Credit Gate Rule:** For ALL movies and before running `generate_flow_clip` batch loops, ALWAYS pause after Stage 3/4, show total clip count, confirm **`x1` output mode**, recommend the best Flow model (**`Omni 1.2 Flash`** / **`Veo Fast`** for regular scenes, **`Veo Quality`** only for key hero scenes), and ask for the user's permission in Bengali.
4. **Stage 4 — Audio-First Narration, Dialogue & SFX:** Call `generate_tts_audio` FIRST (default `speed: 1.12`, `lang: "bn"`) to measure real `duration_sec` and lock `recommended_clips` per beat.
5. **Stage 5–7 — Batched Scenes + T2I + Mandatory 9-Point I2V:**
   - Generate in batches of **5–8 scenes**, passing `continuityState` (injuries, active props, weather, time of day, lighting) and `plannedExitState` between scenes.
   - Every `generate_flow_clip` prompt MUST follow the **9-Point Rule**: (1) Starting frame, (2) Subject position, (3) Facing direction, (4) Single primary action ONLY, (5) Movement direction, (6) Camera movement & lens, (7) Environmental movement, (8) Ending frame, (9) Continuity link.
   - Keep `use_prev_last_frame: true` so `extract_last_frame` chains scenes seamlessly.
6. **Stage 8 — Subtitles, Assembly & Draft Upload:**
   - Generate `.srt` subtitles from Stage 4 beats + YouTube Title, Description, Tags, and Thumbnail Prompt.
   - Call `assemble_movie_part` (Low-RAM sequential lock; never run simultaneously with Flow AI).
   - Call `upload_youtube_draft` with `privacy: "private"` (never auto-publish publicly).
7. **Stage 9 — Single-Scene Revision:** If a clip has face drift or morphing, regenerate ONLY that scene with simplified primary action.
