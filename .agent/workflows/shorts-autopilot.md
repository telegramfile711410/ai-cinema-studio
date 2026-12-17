---
description: Hands-free 30s-90s Vertical 9:16 Viral Shorts Autopilot using cinema-studio-mcp
---

# Shorts Autopilot Workflow (`/shorts-autopilot`)

Execute a fast, hands-free **30s–90s Vertical (9:16)** viral Short in any chosen `video_language` (`bn`, `hi`, `en-IN`, `en-US`, `ta`, `te`, `mr`, `es`) and `voice_gender` (`Male` / `Female`) using `cinema-studio-mcp`.

## Execution Order
1. **Topic Discovery (`find_youtube_outliers`):**
   - If the user did not supply a specific topic, call `find_youtube_outliers` to pick the highest-outlier viral hook.
2. **Viral Hook Script & Character Face Lock:**
   - Write a punchy retention script in `video_language`: **0–3s Scroll-Stopping Hook** → **Fast Escalation** → **Climax/Twist** → **Loopable CTA**.
   - Lock 1–2 main characters/visual anchors with exact English facial/outfit descriptions and `ref_images` PNG paths (Strict No Face Change lock).
3. **Audio-First Shorts TTS (`generate_tts_audio`):**
   - Call `generate_tts_audio` with `video_language`, `voice_gender`, and crisp Shorts pace `speed: 1.15`.
   - Measure `duration_sec` and split into snappy **4.5–6.5 second** vertical clips.
4. **Credit & Model Permission Gate (MANDATORY BEFORE FLOW AI):**
   - Before calling `generate_flow_clip`, calculate the total clip count, confirm **`x1` output mode** (never `x2`), recommend the best cost-efficient Flow model (**`Omni 1.2 Flash`** / **`Veo Fast`** at `720p` for Shorts; reserve Quality models only for hero shots), show the estimated generation count, and ask the user's permission in Bengali!
5. **Vertical 9:16 Generation (`generate_flow_clip`):**
   - Write all T2I & 9-Point I2V prompts in **English** with: `"vertical 9:16 framing, subject centered in upper-middle safe zone leaving bottom 25% clear for captions"`.
   - NEVER include spoken narration inside video prompts.
   - Pass `aspect_ratio: "9:16"`, locked `ref_images`, and `use_prev_last_frame: true` for seamless continuity.
5. **1080×1920 Assembly (`assemble_movie_part`):**
   - Call `assemble_movie_part` with `format: "shorts"`, `video_language`, `burn_subtitles: true`, punchy 2–4 word `.srt` captions, and genre `color_grade` (`golden_myth`, `teal_amber`, `ghibli_warm`, or `noir`).
6. **Private Draft Upload (`upload_youtube_draft`):**
   - Generate Shorts SEO Title (`#shorts`), Description, and Hashtags in `video_language`, then call `upload_youtube_draft` with `privacy: "private"`.
7. **Summary:** Present the final output path, duration, and YouTube draft status in **Bengali**.
