// CRITICAL: 100% Clean Stdout Guard for MCP stdio JSON-RPC transport
console.log = (...args) => console.error(...args);
console.info = (...args) => console.error(...args);

import fs from 'node:fs';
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

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const BRIDGE_DIR = path.dirname(__filename);
const PROJECTS_ROOT = path.join(BRIDGE_DIR, 'projects');
const SELECTORS_PATH = path.join(BRIDGE_DIR, 'flow-selectors.json');
const FLOW_PROFILE_DIR = path.join(BRIDGE_DIR, 'flow-profile');
const DAILY_TRENDS_PATH = path.resolve(BRIDGE_DIR, '..', 'frontend', 'public', 'data', 'daily_trends.json');
const CDP_URL = process.env.CHROME_CDP_URL || 'http://localhost:9222';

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

async function ensureChromeCdpConnected() {
  if (!(await isCdpAlive(CDP_URL))) {
    const exe = findWindowsBrowserExe();
    if (!exe) {
      throw new Error('Chrome/Edge executable not found for automatic CDP launch.');
    }
    fs.mkdirSync(FLOW_PROFILE_DIR, { recursive: true });
    const child = spawn(
      exe,
      [
        '--remote-debugging-port=9222',
        `--user-data-dir=${FLOW_PROFILE_DIR}`,
        'https://labs.google/fx/tools/flow'
      ],
      { detached: true, stdio: 'ignore' }
    );
    child.unref();

    const deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      if (await isCdpAlive(CDP_URL)) break;
      await new Promise((r) => setTimeout(r, 750));
    }
    if (!(await isCdpAlive(CDP_URL))) {
      throw new Error(`Timed out waiting 15s for Chrome CDP at ${CDP_URL}`);
    }
  }
  return chromium.connectOverCDP(CDP_URL);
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
  version: '3.0.0'
});

// 1. find_youtube_outliers
server.tool(
  'find_youtube_outliers',
  'Search YouTube Data API v3 in quota-safe batches (<=50 IDs) for outlier topics, or fall back to daily_trends.json.',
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
        topics: data.topics || []
      });
    }

    return jsonText({ source: 'none', topics: [], message: 'No YOUTUBE_API_KEY and daily_trends.json not found.' });
  }
);

// 2. generate_tts_audio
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

// 3. generate_flow_clip
server.tool(
  'generate_flow_clip',
  'Automate Google Flow AI via Chrome CDP (auto-launching Chrome if needed) with locked character ref images and last-frame continuity.',
  {
    project_id: z.string().min(1),
    part: z.number().int().min(1).default(1),
    scene_id: z.string().min(1),
    prompt: z.string().min(1),
    aspect_ratio: z.enum(['16:9', '9:16']).default('16:9'),
    ref_images: z.array(z.string()).default([]),
    use_prev_last_frame: z.boolean().default(true)
  },
  async ({ project_id, part, scene_id, prompt, aspect_ratio, ref_images, use_prev_last_frame }) => {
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
          next_step: 'Sign into Google Flow AI in the opened Chrome window, then re-run generate_flow_clip.'
        });
      }

      const clipsDir = path.join(PROJECTS_ROOT, project_id, `part_${part}`, 'clips');
      fs.mkdirSync(clipsDir, { recursive: true });
      const outVideoPath = path.join(clipsDir, `scene_${scene_id}.mp4`);

      // Find previous scene's last frame if requested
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
      await promptBox.fill(prompt);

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
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  }
);

// 4. extract_last_frame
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

// 5. assemble_movie_part
server.tool(
  'assemble_movie_part',
  'Assemble a movie Part or 9:16 Short using low-RAM FFmpeg concat demuxer, audio sync, optional color grade, and Indic Unicode .srt subtitles.',
  {
    project_id: z.string().min(1),
    part: z.number().int().min(1).default(1),
    format: z.enum(['movie', 'shorts']).default('movie'),
    video_language: z.string().optional().default('bn'),
    color_grade: z.enum(['none', 'golden_myth', 'teal_amber', 'ghibli_warm', 'noir']).default('none'),
    burn_subtitles: z.boolean().default(true),
    remove_watermark: z.boolean().default(false),
    normalize_loudness: z.boolean().default(true),
    bgm_path: z.string().optional(),
    srt_content: z.string().optional()
  },
  async ({ project_id, part, format, video_language, color_grade, burn_subtitles, remove_watermark, normalize_loudness, bgm_path, srt_content }) => {
    if (activeFlowJobs > 0) {
      return jsonText({
        error: 'Sequential Low-RAM Lock: Flow AI generation is currently active. Wait until Flow jobs finish.'
      });
    }

    // Release any temporary automation tabs to free RAM before FFmpeg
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

// 6. upload_youtube_draft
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

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('cinema-studio-mcp v3.0.0 connected via stdio.');
