// CRITICAL: 100% Clean Stdout Guard for MCP stdio JSON-RPC transport
console.log = (...args) => console.error(...args);
console.info = (...args) => console.error(...args);

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { chromium } from 'playwright';
import { assemblePart, probeAudioDuration } from './movieAssembler.js';
import { uploadYouTubeDraft } from './youtubeUploader.js';
import { classifySceneBatch, classifySceneEngine, generateWanClip } from './wanAutomator.js';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const BRIDGE_DIR = path.dirname(__filename);
const PROJECTS_ROOT = path.join(BRIDGE_DIR, 'projects');
const SELECTORS_PATH = path.join(BRIDGE_DIR, 'flow-selectors.json');
const FLOW_PROFILE_DIR = path.join(BRIDGE_DIR, 'flow-profile');
const DAILY_TRENDS_PATH = path.resolve(BRIDGE_DIR, '..', 'frontend', 'public', 'data', 'daily_trends.json');

dotenv.config({ path: path.join(BRIDGE_DIR, '.env') });
fs.mkdirSync(PROJECTS_ROOT, { recursive: true });

let activeFlowJobs = 0;
const tempAutomationPages = new Set();

function jsonText(obj) {
  return { content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }] };
}

function getEdgeVoiceForLang(videoLanguage = 'bn', voiceGender = 'Male') {
  const isFemale = String(voiceGender).toLowerCase() === 'female';
  const code = String(videoLanguage || 'bn');
  const map = {
    bn: isFemale ? 'bn-IN-TanishaaNeural' : 'bn-IN-BashkarNeural',
    hi: isFemale ? 'hi-IN-SwaraNeural' : 'hi-IN-MadhurNeural',
    'en-IN': isFemale ? 'en-IN-NeerjaNeural' : 'en-IN-PrabhatNeural',
    'en-US': isFemale ? 'en-US-AvaNeural' : 'en-US-AndrewNeural',
    en: isFemale ? 'en-US-AvaNeural' : 'en-US-AndrewNeural',
    ta: isFemale ? 'ta-IN-PallaviNeural' : 'ta-IN-ValluvarNeural',
    te: isFemale ? 'te-IN-ShrutiNeural' : 'te-IN-MohanNeural',
    mr: isFemale ? 'mr-IN-AarohiNeural' : 'mr-IN-ManoharNeural',
    es: isFemale ? 'es-ES-ElviraNeural' : 'es-ES-AlvaroNeural'
  };
  return map[code] || (isFemale ? 'en-US-AvaNeural' : 'en-US-AndrewNeural');
}

async function isCdpAlive(cdpUrl) {
  try {
    const res = await fetch(`${cdpUrl.replace(/\/+$/, '')}/json/version`, {
      signal: AbortSignal.timeout(1500)
    });
    return res.ok;
  } catch {
    return false;
  }
}

function findWindowsBrowserExe() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

/**
 * Zero-conflict Chrome CDP connector:
 * Checks existing flow-mcp port (9333) and bridge port (9222) first so we never launch a duplicate Chrome.
 */
async function ensureChromeCdpConnected() {
  const candidates = [
    process.env.CHROME_CDP_URL,
    'http://127.0.0.1:9333',
    'http://localhost:9222'
  ].filter(Boolean);

  for (const url of candidates) {
    if (await isCdpAlive(url)) {
      return chromium.connectOverCDP(url);
    }
  }

  const exe = findWindowsBrowserExe();
  if (!exe) {
    throw new Error('Chrome/Edge executable not found for automatic CDP launch.');
  }
  const flowMcpProfile = path.join(os.homedir(), '.flow-mcp', 'chrome-profile');
  const profileDir = fs.existsSync(flowMcpProfile) ? flowMcpProfile : FLOW_PROFILE_DIR;
  fs.mkdirSync(profileDir, { recursive: true });

  const child = spawn(
    exe,
    ['--remote-debugging-port=9222', `--user-data-dir=${profileDir}`, 'https://flow.google.com'],
    { detached: true, stdio: 'ignore' }
  );
  child.unref();

  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (await isCdpAlive('http://localhost:9222')) break;
    await new Promise((r) => setTimeout(r, 750));
  }
  if (!(await isCdpAlive('http://localhost:9222'))) {
    throw new Error('Timed out waiting 15s for Chrome CDP at http://localhost:9222');
  }
  return chromium.connectOverCDP('http://localhost:9222');
}

async function extractLastFrameFile(videoPath) {
  const resolved = path.resolve(videoPath);
  const parsed = path.parse(resolved);
  const outPng = path.join(parsed.dir, `${parsed.name}_last.png`);
  await execFileAsync('ffmpeg', [
    '-y',
    '-sseof',
    '-0.1',
    '-i',
    resolved,
    '-vframes',
    '1',
    '-q:v',
    '2',
    outPng
  ]);
  return outPng;
}

const server = new McpServer({
  name: 'cinema-studio-mcp',
  version: '3.1.0'
});

// 1. find_youtube_outliers
server.tool(
  'find_youtube_outliers',
  'Search YouTube Data API v3 in quota-safe batches (<=50 IDs) for top 10 outlier topics, or fall back to daily_trends.json.',
  {
    niche: z.string().min(1),
    region: z.string().optional().default('IN'),
    days: z.number().int().min(1).max(90).optional().default(7)
  },
  async ({ niche, region, days }) => {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (apiKey) {
      try {
        const publishedAfter = new Date(Date.now() - days * 86400000).toISOString();
        const searchParams = new URLSearchParams({
          part: 'snippet',
          type: 'video',
          q: niche,
          order: 'viewCount',
          maxResults: '25',
          publishedAfter,
          regionCode: region,
          key: apiKey
        });
        const sRes = await fetch(`https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`);
        if (!sRes.ok) throw new Error(`YouTube search.list HTTP ${sRes.status}`);
        const sJson = await sRes.json();
        const videoIds = (sJson.items || []).map((i) => i.id?.videoId).filter(Boolean).slice(0, 50);

        if (videoIds.length > 0) {
          const vRes = await fetch(
            `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(',')}&key=${apiKey}`
          );
          const vJson = await vRes.json();
          const videos = vJson.items || [];
          const channelIds = [...new Set(videos.map((v) => v.snippet?.channelId).filter(Boolean))].slice(0, 50);

          const subsMap = {};
          if (channelIds.length > 0) {
            const cRes = await fetch(
              `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${channelIds.join(',')}&key=${apiKey}`
            );
            const cJson = await cRes.json();
            for (const ch of cJson.items || []) {
              subsMap[ch.id] = Math.max(1, Number(ch.statistics?.subscriberCount || 1000));
            }
          }

          const ranked = videos
            .map((v) => {
              const views = Number(v.statistics?.viewCount || 0);
              const subs = subsMap[v.snippet?.channelId] || 1000;
              return {
                videoId: v.id,
                title: v.snippet?.title,
                channelTitle: v.snippet?.channelTitle,
                views,
                subscribers: subs,
                outlierScore: +(views / subs).toFixed(2)
              };
            })
            .sort((a, b) => b.outlierScore - a.outlierScore)
            .slice(0, 10);

          return jsonText({ source: 'youtube_api_v3', niche, region, days, topics: ranked });
        }
      } catch (err) {
        console.error('YouTube API fallback triggered:', err.message);
      }
    }

    if (fs.existsSync(DAILY_TRENDS_PATH)) {
      const data = JSON.parse(fs.readFileSync(DAILY_TRENDS_PATH, 'utf-8'));
      return jsonText({
        source: 'daily_trends_json_fallback',
        generatedAt: data.generatedAt,
        topics: (data.topics || []).slice(0, 10)
      });
    }

    return jsonText({ source: 'none', topics: [], message: 'No YOUTUBE_API_KEY and daily_trends.json not found.' });
  }
);

const GENRE_RULEBOOKS = {
  'Hindu Mythology':
    'Volumetric golden god-rays piercing temple incense mist, flickering diya oil-lamp practicals, celestial divine aura, golden/amber rim lighting on crowns/jewelry/astras, low-angle heroic framing, culturally accurate attire/tilak, STRICT Facial Identity Lock. VIRAL PACING (5-Channel Verified): Full Movie target 18-26 min (3x6-8 min parts); Hook 0:00-0:25 (Shorts: 0:00-0:03) using Forbidden "WHY?" question / In-Media-Res curse-action shock / Arrogant challenge; Cut speed 2-3s battle / 3-5s story (no repeated angles); VO:Dialogue 85:15 (65:35 for ego-clash drama) with muteFlowOnNarration=true; 0.4-0.6s near-silence drop before twists + shankh/drum impact hit; Main Twist/Reversal at 70-82% of runtime; Dark-vs-Gold 2-character conflict thumbnail + SHORT MOVIE/4K badges + 2-4 word gold title; Ending shloka or next-episode teaser + CTA.',
  'Hollywood Sci-Fi':
    'Moody teal-and-amber or cold cyan/tungsten industrial rim lighting, volumetric fog spotlights, cockpit/HUD bounce light on faces, anamorphic widescreen framing, weathered brushed metal & grounded VFX (avoid plastic skin).',
  '3D Animated Feature':
    'High-end stylized 3D feature animation, global illumination, subsurface scattering, vibrant rim lighting, volumetric god-rays, expressive silhouettes.',
  '2D Stylized/Ghibli Animation':
    'Luminous hand-painted 2D anime watercolor sky, dappled sunlight through lush foliage, soft cel-shaded highlights, gentle breeze.',
  'Horror & Mystery Thriller':
    'Low-key chiaroscuro lighting, deep shadows, cold moonlight beams, flickering practical bulbs, unsettling negative space.',
  'Historical/Documentary':
    'Period-accurate natural daylight, candlelit interiors, dusty sunbeams, historically accurate costumes & tactile textures.'
};

function runPromptQc(scenes = [], bible = {}) {
  const warnings = [];
  const chars = bible?.characters || [];
  const worlds = bible?.worlds || [];
  if (chars.length === 0) {
    warnings.push('Stage 3 Bible missing Character Reference (characters[]).');
  }
  if (worlds.length === 0) {
    warnings.push('Stage 3 Bible missing Background/World Reference (worlds[]).');
  }
  for (const sc of scenes) {
    const i2v = String(sc.i2vPrompt || '');
    const imgP = String(sc.imagePrompt || '');
    const combined = `${imgP} ${i2v}`;
    if (/\b(narrator says|voiceover|voice-over|narration:)\b/i.test(i2v) || /["“].{15,}["”]/.test(i2v)) {
      warnings.push(`Scene ${sc.sceneNumber}: Narrator speech leaked into video prompt.`);
    }
    if (/\b(no|without|never|avoid)\s+(crown|peacock|shiva|tripundra|second body|duplicate|shoulders|torso|armor|arrows|phone)\b/i.test(combined)) {
      warnings.push(`Scene ${sc.sceneNumber}: Negative-object phrase detected ("NO <object>"). Use positive-only wording so Flow does not hallucinate the unwanted item.`);
    }
    if (/\b(offering|sacred head|severed|sheesh|vishwaroop|transform|disguise)\b/i.test(i2v) && !sc.firstFrame && !sc.startImage) {
      warnings.push(`Scene ${sc.sceneNumber}: High-stakes offering/transformation shot should use Image-First workflow (generate 0-credit still -> visual QC -> lock first_frame I2V).`);
    }
    for (const ch of chars) {
      const token = String(ch.exactOutfit || '').split(/\s+/).find((w) => w.length > 4);
      if (token && !i2v.toLowerCase().includes(token.toLowerCase())) {
        warnings.push(`Scene ${sc.sceneNumber}: Locked outfit anchor (${token}) for ${ch.name || ch.id} may be missing.`);
      }
    }
  }
  return warnings;
}

// 2. plan_cinema_project (9-Stage State, Character Lock, Higgsfield Camera & QC)
server.tool(
  'plan_cinema_project',
  'Create or update a 9-Stage Cinema Studio project manifest (project.json) with Strict Character Face Lock, Genre Rulebooks, Higgsfield Camera Rigs, 9-Point I2V prompts, and QC validation.',
  {
    project_id: z.string().min(1),
    topic: z.string().min(1),
    genre: z.string().default('Hindu Mythology'),
    video_language: z.string().default('bn'),
    voice_gender: z.enum(['Male', 'Female']).default('Male'),
    aspect_ratio: z.enum(['16:9', '9:16']).default('9:16'),
    duration_seconds: z.number().int().min(15).max(7200).default(30),
    camera_movement: z.string().default('Slow Push-In (Dolly)'),
    lens_format: z.string().default('Anamorphic Widescreen (35mm/50mm, oval bokeh)'),
    visual_style: z.enum(['3D Stylized Epic', 'Live-Action Epic', 'Ghibli 2D Anime', 'Dark UE5 Fantasy']).default('3D Stylized Epic'),
    stage_data: z.record(z.any()).optional()
  },
  async ({ project_id, topic, genre, video_language, voice_gender, aspect_ratio, duration_seconds, camera_movement, lens_format, visual_style, stage_data }) => {
    const projectDir = path.join(PROJECTS_ROOT, project_id);
    fs.mkdirSync(projectDir, { recursive: true });
    const manifestPath = path.join(projectDir, 'project.json');

    let existing = {};
    if (fs.existsSync(manifestPath)) {
      existing = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    }

    const rulebook = GENRE_RULEBOOKS[genre] || GENRE_RULEBOOKS['Hindu Mythology'];
    const updated = {
      ...existing,
      project_id,
      topic,
      genre,
      video_language,
      voice_gender,
      aspect_ratio,
      duration_seconds,
      camera_movement,
      lens_format,
      genre_rulebook: rulebook,
      updatedAt: new Date().toISOString(),
      ...(stage_data ? { stages: { ...(existing.stages || {}), ...stage_data } } : {})
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey && !stage_data && !existing.stages) {
      try {
        const model = process.env.GEMINI_MODEL_ID || 'gemini-3.5-flash-lite';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const prompt = `Create a 9-Stage Cinema Studio JSON plan for:
Topic: "${topic}"
Genre: ${genre}
Genre Rulebook: ${rulebook}
Visual Style Preset: ${visual_style}
Camera Rig: ${camera_movement} | Lens: ${lens_format}
Video Language: ${video_language} (${voice_gender})
Aspect Ratio: ${aspect_ratio} (${aspect_ratio === '9:16' ? 'Shorts 0:00-0:03 hook; scenes 9:16; character sheets ALWAYS 16:9' : 'Full Movie 0:00-0:20 hook + cliffhanger; scenes 16:9; character sheets 16:9'})
Duration: ${duration_seconds} seconds

STRICT RULES:
1. Narration, Dialogue, Subtitles, and YouTube SEO in ${video_language}.
2. STRICT 13-POINT STORY DEVELOPMENT & CAUSE-AND-EFFECT RULE: stage2_architecture MUST build a logical cause-and-effect story covering all 13 beats (1. Strong opening hook, 2. Main character introduction, 3. Main objective, 4. Central mystery/conflict, 5. Emotional connection, 6. Rising tension, 7. Obstacles & danger, 8. Character development, 9. Unexpected twists, 10. Major revelation, 11. Climax, 12. Emotional resolution, 13. Memorable ending). Every major event must connect to earlier setups or influence later events; strictly avoid random twists, unnecessary characters, repetitive scenes, and unexplained developments.
3. stage3_bible MUST define BOTH "characters" (exact English facialStructure, 2-line fixedCostumeBlock, exactOutfit, and ALWAYS a 16:9 5-View Turnaround Sheet referenceImagePrompt: Front, Back, Left, Right, Close-Up) AND "worlds" (exact English background/environment architecture, lighting, referenceImagePrompt) for 0-credit reference generation.
4. FRESH TAKE RULE: Always generate unique, fresh scene choreography, camera angles, and descriptions (never reuse old static prompts).
5. ALL imagePrompt and i2vPrompt MUST be crisp English, inject the locked facialStructure & 2-line fixedCostumeBlock verbatim, follow the 9-Point I2V Rule (1 single primary action), depict 1-second-before-impact Anticipation Pose in Start Images, refer to "the exact existing weapons already in their hands" in I2V, start I2V with "Exact visual continuity from the provided starting image..." (or use Quick Anchor [Name + Age + 1 Visual Identifier + Mood/State Change] for T2V), support X.1a -> X.1b transformation pairs, use Diegetic SFX ONLY ("NO background music, NO musical score"), keep natural eye-line ("zero characters look directly at the camera"), and NEVER include spoken narration.
6. POLICY-SAFE ACTION SUBSTITUTES: NEVER use blood, bleeding, gore, kill, stab, or decapitation; use armor-plate sparks, golden/plasma shockwaves, collapsing debris, and ember bursts.
7. STRICT HIGGSFIELD CAMERA RIG & LENS RULE: Every i2vPrompt MUST explicitly name a Higgsfield virtual camera rig (Crash Zoom, Snorricam Body-Mount, Dolly Zoom, FPV Drone Dive, 360 Bullet-Time Orbit, Crane Rise, Slow Push-In, Handheld Tension, Anamorphic Rack Focus, or Static Locked-Off) AND a cinema lens (24mm IMAX, 35mm Anamorphic, 50mm Anamorphic, 85mm Portrait, or 100mm Macro).
8. STRICT NARRATION + CHARACTER DIALOGUE MIX: stage4_audio_beats MUST blend dramatic Narrator beats (speaker: "Narrator", voice: "Charon") with in-scene Character Dialogue beats (speaker: character name, distinct voice e.g. "Orus", "Alnilam", "Aoede") for Hollywood cinema pacing (while keeping spoken transcript text strictly OUT of imagePrompt and i2vPrompt).
9. STRICT MULTI-SHOT & MULTI-ANGLE CINEMATIC BLUEPRINT: Plan each dramatic scene freely with 3–5+ varied shots & camera angles (e.g. Wide Establishing 24mm Crane Rise -> Medium Entry 35mm Steadicam -> Over-The-Shoulder 50mm Rack Focus -> Hero Close-Up 85mm Push-In / 360 Orbit -> Pull-Back Exit). NEVER repeat the exact same camera angle or rig in two consecutive clips.
10. IMAGE-FIRST, POSITIVE-ONLY & STATE/LOCATION LOCK (CRITICAL):
    - POSITIVE-ONLY PROMPTING: Never name unwanted items even negatively ("NO crown", "NO second body", "NO Shiva stripes"). Describe ONLY what IS visible in frame.
    - IMAGE-FIRST ROLE LOCK: For multi-character offerings, transformations, or sacred-head scenes, generate a 0-credit 16:9 Start Image FIRST, visually verify character identity/role/tilak/count, clean any corner sparkle with delogo, THEN run first_frame-locked I2V.
    - POST-TRANSFORMATION STATE LOCK: Once a character changes state (e.g. disguise or Sheesh Dan sacrifice), create a variant state sheet (CHAR_XXB) and NEVER revert to the earlier full-body ref in later scenes.
    - LOCATION CONTINUITY LOCK: Extract a clean establishing frame from the first clip of a location and attach it as reference_images slot 3 on follow-up shots so trees, bells, cloth, stairs, and lighting stay identical.
${genre === 'Hindu Mythology' ? `11. MYTHOLOGY VIRAL RETENTION BLUEPRINT (5-Channel Verified, 15.9M+ views):
    - OPENING HOOK: ${aspect_ratio === '9:16' ? '0:00-0:03 immediate visual shock + 1 crisp forbidden "WHY?" question' : '0:00-0:25 intense hook using (A) Forbidden "WHY?" paradox questions, (B) In-Media-Res curse/battle shock, or (C) Arrogant challenger quote — plus tease the climax'}.
    - CUTTING SPEED: 2-3s fast cuts in battles/thrillers, 3-5s in story/emotion; never repeat the same camera rig/angle in consecutive shots.
    - VO : DIALOGUE RATIO: 85% deep resonant Narrator (Charon, muteFlowOnNarration=true) + 15% intense character dialogue (use 65:35 for ego-clash/diplomacy dramas).
    - BGM / SFX SILENCE DROP: Mark explicit 0.4-0.6s near-silence drops right before twists, curses, third-eye opens, or divine reveals, followed by shankh/drum/impact SFX.
    - TWIST PLACEMENT LAW: Place the primary unexpected twist/reversal at 70%-82% of total runtime (teased at opening, paid off near climax).
    - ENDING & THUMBNAIL: End with emotional resolution + Sanskrit shloka OR next-episode teaser + comment/subscribe CTA. Include stage8_seo thumbnailConcept for a dark-vs-gold 2-character conflict frame with SHORT MOVIE/4K badges and a 2-4 word metallic gold title.` : ''}
Return JSON with keys: stage1_concept, stage2_architecture, stage3_bible, stage4_audio_beats, stage5_7_scenes, stage8_seo.`;

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        });
        if (res.ok) {
          const data = await res.json();
          const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (txt) updated.stages = JSON.parse(txt);
        }
      } catch (err) {
        console.error('Gemini planner note:', err.message);
      }
    }

    const qcWarnings = runPromptQc(updated.stages?.stage5_7_scenes || [], updated.stages?.stage3_bible || {});
    updated.qc_warnings = qcWarnings;
    fs.writeFileSync(manifestPath, JSON.stringify(updated, null, 2), 'utf-8');
    return jsonText({ ok: true, manifest_path: manifestPath, qc_warnings: qcWarnings, project: updated });
  }
);

// 3. generate_tts_audio
server.tool(
  'generate_tts_audio',
  'Generate Free Edge TTS voiceover MP3 using video_language + voice_gender, measure exact duration with ffprobe, and compute recommended clip count.',
  {
    project_id: z.string().min(1),
    part: z.number().int().min(1).default(1),
    scene_id: z.string().min(1),
    text: z.string().min(1),
    video_language: z.string().optional().default('bn'),
    voice_gender: z.enum(['Male', 'Female']).optional().default('Male'),
    lang: z.string().optional(),
    speed: z.number().optional().default(1.12)
  },
  async ({ project_id, part, scene_id, text, video_language, voice_gender, lang, speed }) => {
    const safeSpeed = Math.max(0.85, Math.min(1.35, Number(speed) || 1.12));
    const resolvedLang = lang || video_language || 'bn';
    const voice = getEdgeVoiceForLang(resolvedLang, voice_gender);
    const pct = Math.round((safeSpeed - 1) * 100);
    const rateStr = pct >= 0 ? `+${pct}%` : `${pct}%`;

    const audioDir = path.join(PROJECTS_ROOT, project_id, `part_${part}`, 'audio');
    fs.mkdirSync(audioDir, { recursive: true });
    const audioPath = path.join(audioDir, `scene_${scene_id}.mp3`);

    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate: rateStr });
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    fs.writeFileSync(audioPath, Buffer.concat(chunks));

    const durationSec = await probeAudioDuration(audioPath);
    const recommendedClips = Math.max(1, Math.ceil((durationSec || 7.5) / 7.5));

    return jsonText({
      audio_path: audioPath,
      voice,
      speed: safeSpeed,
      duration_sec: +durationSec.toFixed(2),
      recommended_clips: recommendedClips
    });
  }
);

// 4. generate_flow_storyboard (0-Credit Nano Banana 3 Image Mode)
server.tool(
  'generate_flow_storyboard',
  'Generate a 0-credit storyboard reference image in Google Flow AI (Image mode, Nano Banana 3) via Chrome CDP before spending video credits.',
  {
    project_id: z.string().min(1),
    part: z.number().int().min(1).default(1),
    scene_id: z.string().min(1),
    prompt: z.string().min(1),
    aspect_ratio: z.enum(['16:9', '9:16']).default('9:16'),
    ref_images: z.array(z.string()).default([])
  },
  async ({ project_id, part, scene_id, prompt, aspect_ratio, ref_images }) => {
    activeFlowJobs += 1;
    let browser;
    try {
      const selectors = JSON.parse(fs.readFileSync(SELECTORS_PATH, 'utf-8'));
      browser = await ensureChromeCdpConnected();
      const context = browser.contexts()[0] || (await browser.newContext());
      const page = await context.newPage();
      tempAutomationPages.add(page);

      await page.goto(selectors.flowUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      const currentUrl = page.url();
      if (currentUrl.includes('accounts.google.com') || currentUrl.includes('ServiceLogin')) {
        return jsonText({
          status: 'PAUSED_NEEDS_USER_ACTION',
          reason: 'Google Flow AI requires Sign-In.',
          next_step: 'Sign into Google Flow AI in Chrome, then re-run generate_flow_storyboard.'
        });
      }

      const refsDir = path.join(PROJECTS_ROOT, project_id, `part_${part}`, 'refs');
      fs.mkdirSync(refsDir, { recursive: true });
      const outImgPath = path.join(refsDir, `scene_${scene_id}.png`);

      if (selectors.settingsTrigger) {
        const stBtn = page.locator(selectors.settingsTrigger).first();
        if ((await stBtn.count()) > 0) {
          await stBtn.click().catch(() => {});
          await page.locator("button.mat-button-toggle-button[role='radio']:has-text('Image')").first().click().catch(() => {});
          const arSelector = aspect_ratio === '9:16' ? selectors.aspectRatio9x16 : selectors.aspectRatio16x9;
          await page.locator(arSelector).first().click().catch(() => {});
          if (selectors.outputsPerPrompt1) {
            await page.locator(selectors.outputsPerPrompt1).first().click().catch(() => {});
          }
          await page.keyboard.press('Escape').catch(() => {});
        }
      }

      const attachList = ref_images.filter((p) => p && fs.existsSync(p));
      if (attachList.length > 0) {
        const fileInput = page.locator(selectors.uploadReferenceInput).first();
        if ((await fileInput.count()) > 0) {
          await fileInput.setInputFiles(attachList);
        }
      }

      const promptBox = page.locator(selectors.promptTextarea).first();
      await promptBox.waitFor({ timeout: 12000 });
      await promptBox.fill(effectivePrompt);

      const genBtn = page.locator(selectors.generateButton).first();
      await genBtn.waitFor({ timeout: 8000 });
      await genBtn.click();

      const dlBtn = page.locator(selectors.downloadVideoButton).first();
      await dlBtn.waitFor({ timeout: 120000 });
      const [download] = await Promise.all([page.waitForEvent('download'), dlBtn.click()]);
      await download.saveAs(outImgPath);

      return jsonText({ status: 'OK', credits_used: 0, image_path: outImgPath });
    } catch (err) {
      return jsonText({
        status: 'PAUSED_NEEDS_USER_ACTION',
        reason: err.message,
        next_step: 'Check Chrome Flow AI tab and retry generate_flow_storyboard.'
      });
    } finally {
      activeFlowJobs = Math.max(0, activeFlowJobs - 1);
      if (browser) await browser.close().catch(() => {});
    }
  }
);

// 5. generate_flow_clip (Hybrid Video Mode: Google Flow x1 OR Wan 2.1 Colab Free)
server.tool(
  'generate_flow_clip',
  'Generate a video clip via Hybrid Router: Google Flow AI (720p/1080p) OR Wan 2.1 Colab Free (0 credits, no action filter), using locked 0-credit ref_images and last-frame continuity.',
  {
    project_id: z.string().min(1),
    part: z.number().int().min(1).default(1),
    scene_id: z.string().min(1),
    prompt: z.string().min(1),
    aspect_ratio: z.enum(['16:9', '9:16']).default('16:9'),
    ref_images: z.array(z.string()).default([]),
    use_prev_last_frame: z.boolean().default(true),
    engine: z.enum(['auto', 'flow', 'wan']).default('flow'),
    engine_mode: z.enum(['flow_only', 'auto_hybrid', 'wan_only']).default('flow_only'),
    wan_colab_url: z.string().optional(),
    duration_sec: z.number().min(3).max(15).default(5),
    camera_rig: z.string().default('Auto Higgsfield'),
    lens_format: z.string().default('35mm Anamorphic')
  },
  async ({
    project_id,
    part,
    scene_id,
    prompt,
    aspect_ratio,
    ref_images,
    use_prev_last_frame,
    engine,
    engine_mode,
    wan_colab_url,
    duration_sec,
    camera_rig,
    lens_format
  }) => {
    const hasCamera = /\b(crash zoom|snorricam|dolly zoom|fpv|bullet-time|orbit|crane|push-in|pull-back|handheld|rack focus|steadicam|static locked-off)\b/i.test(prompt);
    const rigLabel = camera_rig && camera_rig !== 'Auto Higgsfield' ? camera_rig : 'Slow Push-In cinematic camera';
    const effectivePrompt = hasCamera ? prompt : `${prompt} [Higgsfield Rig: ${rigLabel}, ${lens_format} cinema lens, natural motion blur]`;

    const decision = classifySceneEngine({
      prompt: effectivePrompt,
      engineOverride: engine,
      mode: engine_mode
    });

    if (decision.engine === 'wan') {
      const clipsDir = path.join(PROJECTS_ROOT, project_id, `part_${part}`, 'clips');
      fs.mkdirSync(clipsDir, { recursive: true });
      const outVideoPath = path.join(clipsDir, `scene_${scene_id}.mp4`);
      let primaryRef = ref_images.find((p) => p && fs.existsSync(p)) || null;
      if (!primaryRef && use_prev_last_frame) {
        const existingLastFrames = fs
          .readdirSync(clipsDir)
          .filter((f) => f.endsWith('_last.png') && !f.startsWith(`scene_${scene_id}_`))
          .sort();
        if (existingLastFrames.length > 0) {
          primaryRef = path.join(clipsDir, existingLastFrames[existingLastFrames.length - 1]);
        }
      }
      const wanResult = await generateWanClip({
        wanColabUrl: wan_colab_url,
        prompt: effectivePrompt,
        refImagePath: primaryRef,
        aspectRatio: aspect_ratio,
        durationSec: duration_sec,
        outPath: outVideoPath
      });
      return jsonText({ ...wanResult, routing_reason: decision.reason });
    }

    activeFlowJobs += 1;
    let browser;
    try {
      const selectors = JSON.parse(fs.readFileSync(SELECTORS_PATH, 'utf-8'));
      browser = await ensureChromeCdpConnected();
      const context = browser.contexts()[0] || (await browser.newContext());
      const page = await context.newPage();
      tempAutomationPages.add(page);

      await page.goto(selectors.flowUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

      const currentUrl = page.url();
      if (currentUrl.includes('accounts.google.com') || currentUrl.includes('ServiceLogin')) {
        return jsonText({
          status: 'PAUSED_NEEDS_USER_ACTION',
          reason: 'Google Flow AI requires Sign-In.',
          next_step: 'Sign into Google Flow AI in Chrome, then re-run generate_flow_clip.'
        });
      }

      const clipsDir = path.join(PROJECTS_ROOT, project_id, `part_${part}`, 'clips');
      fs.mkdirSync(clipsDir, { recursive: true });
      const outVideoPath = path.join(clipsDir, `scene_${scene_id}.mp4`);

      const attachList = [...ref_images].filter((p) => p && fs.existsSync(p));
      if (use_prev_last_frame) {
        const existingLastFrames = fs
          .readdirSync(clipsDir)
          .filter((f) => f.endsWith('_last.png') && !f.startsWith(`scene_${scene_id}_`))
          .sort();
        if (existingLastFrames.length > 0) {
          attachList.unshift(path.join(clipsDir, existingLastFrames[existingLastFrames.length - 1]));
        }
      }

      if (attachList.length > 0) {
        const fileInput = page.locator(selectors.uploadReferenceInput).first();
        if ((await fileInput.count()) > 0) {
          await fileInput.setInputFiles(attachList);
        }
      }

      if (selectors.settingsTrigger) {
        const stBtn = page.locator(selectors.settingsTrigger).first();
        if ((await stBtn.count()) > 0) {
          await stBtn.click().catch(() => {});
          if (selectors.videoModeRadio) {
            await page.locator(selectors.videoModeRadio).first().click().catch(() => {});
          }
          const arSelector = aspect_ratio === '9:16' ? selectors.aspectRatio9x16 : selectors.aspectRatio16x9;
          await page.locator(arSelector).first().click().catch(() => {});
          if (selectors.outputsPerPrompt1) {
            await page.locator(selectors.outputsPerPrompt1).first().click().catch(() => {});
          }
          await page.keyboard.press('Escape').catch(() => {});
        }
      }

      const promptBox = page.locator(selectors.promptTextarea).first();
      await promptBox.waitFor({ timeout: 12000 });
      await promptBox.fill(effectivePrompt);

      const genBtn = page.locator(selectors.generateButton).first();
      await genBtn.waitFor({ timeout: 8000 });
      await genBtn.click();

      const dlBtn = page.locator(selectors.downloadVideoButton).first();
      await dlBtn.waitFor({ timeout: 240000 });
      const [download] = await Promise.all([page.waitForEvent('download'), dlBtn.click()]);
      await download.saveAs(outVideoPath);

      const lastFramePath = await extractLastFrameFile(outVideoPath);
      return jsonText({ status: 'OK', video_path: outVideoPath, last_frame_path: lastFramePath });
    } catch (err) {
      return jsonText({
        status: 'PAUSED_NEEDS_USER_ACTION',
        reason: err.message,
        next_step: 'Check Chrome Flow AI tab for login, CAPTCHA, or UI changes, then retry generate_flow_clip.'
      });
    } finally {
      activeFlowJobs = Math.max(0, activeFlowJobs - 1);
      if (browser) await browser.close().catch(() => {});
    }
  }
);

// 6. extract_last_frame
server.tool(
  'extract_last_frame',
  'Extract the exact final frame from an MP4 clip as <basename>_last.png using FFmpeg.',
  {
    video_path: z.string().min(1)
  },
  async ({ video_path }) => {
    if (!fs.existsSync(video_path)) {
      return jsonText({ error: `Video file not found: ${video_path}` });
    }
    const lastFramePath = await extractLastFrameFile(video_path);
    return jsonText({ last_frame_path: lastFramePath });
  }
);

// 7. assemble_movie_part
server.tool(
  'assemble_movie_part',
  'Assemble a movie Part or 9:16 Short using low-RAM FFmpeg concat demuxer, audio sync, -14 LUFS loudness, optional watermark delogo, color grade, and Indic Unicode .srt subtitles.',
  {
    project_id: z.string().min(1),
    part: z.number().int().min(1).default(1),
    format: z.enum(['movie', 'shorts']).default('movie'),
    video_language: z.string().optional().default('bn'),
    color_grade: z.enum(['none', 'golden_myth', 'teal_amber', 'ghibli_warm', 'noir']).default('none'),
    burn_subtitles: z.boolean().default(true),
    karaoke_captions: z.boolean().default(true),
    auto_bgm: z.enum(['none', 'epic_drums', 'mystic_drone', 'scifi_pulse']).default('none'),
    remove_watermark: z.boolean().default(false),
    normalize_loudness: z.boolean().default(true),
    bgm_path: z.string().optional(),
    srt_content: z.string().optional()
  },
  async ({ project_id, part, format, video_language, color_grade, burn_subtitles, karaoke_captions, auto_bgm, remove_watermark, normalize_loudness, bgm_path, srt_content }) => {
    if (activeFlowJobs > 0) {
      return jsonText({
        error: 'Sequential Low-RAM Lock: Flow AI generation is currently active. Wait until Flow jobs finish.'
      });
    }

    for (const p of tempAutomationPages) {
      await p.close().catch(() => {});
    }
    tempAutomationPages.clear();

    const projectDir = path.join(PROJECTS_ROOT, project_id);
    const partDir = path.join(projectDir, `part_${part}`);
    const clipsDir = path.join(partDir, 'clips');
    const audioDir = path.join(partDir, 'audio');

    const clipPaths = fs.existsSync(clipsDir)
      ? fs
          .readdirSync(clipsDir)
          .filter((f) => f.endsWith('.mp4'))
          .sort()
          .map((f) => path.join(clipsDir, f))
      : [];

    const audioPaths = fs.existsSync(audioDir)
      ? fs
          .readdirSync(audioDir)
          .filter((f) => f.endsWith('.mp3') || f.endsWith('.wav'))
          .sort()
          .map((f) => path.join(audioDir, f))
      : [];

    const srtPath = path.join(projectDir, 'subtitles.srt');
    if (srt_content) {
      fs.mkdirSync(projectDir, { recursive: true });
      fs.writeFileSync(srtPath, srt_content, 'utf-8');
    }

    const gradeMap = {
      none: 'none',
      golden_myth: 'golden-myth',
      teal_amber: 'teal-amber',
      ghibli_warm: 'ghibli-warm',
      noir: 'noir-thriller'
    };

    const outputPath = await assemblePart({
      projectDir,
      partNumber: part,
      clipPaths,
      narrationAudioPaths: audioPaths,
      bgmPath: bgm_path || null,
      srtPath: fs.existsSync(srtPath) ? srtPath : null,
      burnSubtitles: burn_subtitles,
      karaokeCaptions: karaoke_captions,
      autoBgm: auto_bgm,
      colorGrade: gradeMap[color_grade] || 'none',
      format,
      videoLanguage: video_language,
      removeWatermark: remove_watermark,
      normalizeLoudness: normalize_loudness,
      logger: (m) => console.error(m)
    });

    const durationSec = await probeAudioDuration(outputPath).catch(() => 0);
    const stats = fs.statSync(outputPath);

    return jsonText({
      output_path: outputPath,
      duration_sec: +durationSec.toFixed(2),
      file_size_mb: +(stats.size / (1024 * 1024)).toFixed(2)
    });
  }
);

// 8. upload_youtube_draft
server.tool(
  'upload_youtube_draft',
  'Upload rendered MP4 to YouTube strictly as a Private or Unlisted Draft using OAuth2.',
  {
    video_path: z.string().min(1),
    title: z.string().min(1),
    description: z.string().default(''),
    tags: z.array(z.string()).default([]),
    thumbnail_path: z.string().optional(),
    privacy: z.enum(['private', 'unlisted']).default('private')
  },
  async ({ video_path, title, description, tags, thumbnail_path, privacy }) => {
    try {
      const result = await uploadYouTubeDraft({
        videoPath: video_path,
        title,
        description,
        tags,
        privacyStatus: privacy,
        logger: (m) => console.error(m)
      });
      return jsonText({ ...result, thumbnail_noted: thumbnail_path || null });
    } catch (err) {
      return jsonText({
        status: 'OAUTH_SETUP_REQUIRED',
        error: err.message,
        setup_steps: [
          '1. Enable YouTube Data API v3 in Google Cloud Console and download OAuth Desktop JSON as bridge-server/client_secret.json.',
          '2. Start bridge-server and authorize via GET /api/youtube/auth-url to create bridge-server/oauth-tokens.json.',
          '3. Re-run upload_youtube_draft (always locked to private/unlisted).'
        ]
      });
    }
  }
);

// 9. classify_video_engines (Smart Hybrid Router: Flow vs Wan 2.1 Colab)
server.tool(
  'classify_video_engines',
  'Automatically classify scenes into Google Flow (hero/character shots) vs Wan 2.1 Colab Free (heavy action/combat, 0 credits) and compute exact credit estimates.',
  {
    scenes: z.array(
      z.object({
        sceneId: z.string().optional(),
        prompt: z.string().optional(),
        i2vPrompt: z.string().optional(),
        engineOverride: z.enum(['auto', 'flow', 'wan']).optional()
      })
    ),
    mode: z.enum(['flow_only', 'auto_hybrid', 'wan_only']).default('flow_only'),
    credits_per_flow_clip: z.number().int().min(1).default(8)
  },
  async ({ scenes, mode, credits_per_flow_clip }) => {
    const plan = classifySceneBatch(scenes, mode);
    const flowCount = plan.filter((p) => p.engine === 'flow').length;
    const wanCount = plan.filter((p) => p.engine === 'wan').length;
    return jsonText({
      mode,
      total_scenes: plan.length,
      flow_scenes: flowCount,
      wan_scenes: wanCount,
      estimated_flow_credits: flowCount * credits_per_flow_clip,
      credits_saved_by_wan: wanCount * credits_per_flow_clip,
      plan
    });
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('cinema-studio-mcp v3.1.0 (Unified Master MCP) connected via stdio.');
