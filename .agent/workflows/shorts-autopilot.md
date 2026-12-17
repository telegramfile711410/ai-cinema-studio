---
description: Unified cinema-studio-mcp 30s-90s Vertical 9:16 Shorts Autopilot with Permission Checkpoints
---

# Unified Shorts Autopilot (`/shorts-autopilot`)

Run a fast **30s–90s Vertical (9:16)** Short using **ONLY `cinema-studio-mcp`** (`v3.1.0`).

## Execution & Permission Checkpoints (Explain in Bengali!)
1. **Research (`0` Credits):** If no topic given, call `find_youtube_outliers` and ask user to pick a topic.
2. **Plan, Character Lock & Audio-First (`0` Credits):**
   - Call `plan_cinema_project` (`aspect_ratio: "9:16"`, `video_language`, `voice_gender`).
   - Call `generate_tts_audio` (`speed: 1.15`) to measure real seconds & compute clip count.
   - Call `generate_flow_storyboard` (`0` credits) for vertical reference frames.
3. **Credit & Model Permission Gate (MANDATORY):**
   - Show exact clip count, **`x1` mode**, and recommended model (`Omni 1.2 Flash` or `Veo 3.1 - Lite`), and ask the user's permission before calling `generate_flow_clip`.
4. **9:16 Video & Last-Frame Continuity:**
   - Call `generate_flow_clip` (`aspect_ratio: "9:16"`, `use_prev_last_frame: true`).
5. **1080×1920 Assembly & Draft Gate:**
   - Call `assemble_movie_part(format: "shorts", video_language, burn_subtitles: true, remove_watermark: true, normalize_loudness: true)`.
   - Show final `.mp4` path & size, then ask permission before calling `upload_youtube_draft(privacy: "private")`.
