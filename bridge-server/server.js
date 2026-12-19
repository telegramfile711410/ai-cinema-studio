import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { FlowAutomator } from './flowAutomator.js';
import { assemblePart, imageToKenBurnsClip, mergeAllParts, probeAudioDuration } from './movieAssembler.js';
import { getOAuthClient, uploadYouTubeDraft } from './youtubeUploader.js';
import { callMcpStdio, loadMcpServersConfig } from './mcpBridge.js';
import { classifySceneBatch, classifySceneEngine, generateWanClip } from './wanAutomator.js';

const PORT = Number(process.env.PORT || 3456);
const PROJECTS_ROOT = path.resolve('projects');
fs.mkdirSync(PROJECTS_ROOT, { recursive: true });

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// CORS + Private Network Access (PNA) for HTTPS GitHub Pages -> Localhost
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});
app.use(cors());
app.use(express.json({ limit: '150mb' }));

function broadcast(type, message, extra = {}) {
  const payload = JSON.stringify({ type, message, timestamp: new Date().toISOString(), ...extra });
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(payload);
    }
  }
  console.log(`[${type}] ${message}`);
}

const flow = new FlowAutomator({
  selectorsPath: path.resolve('flow-selectors.json'),
  cdpUrl: process.env.CHROME_CDP_URL || 'http://localhost:9222',
  logger: (msg) => broadcast('flow', msg)
});

// Strict Sequential Resource Lock (8GB RAM Safe):
// Never run Chrome/Flow AI and FFmpeg encoding simultaneously.
let activePhase = 'IDLE'; // IDLE | PHASE_1_AUDIO | PHASE_2_FLOW_AI | PHASE_3_FFMPEG

function decodeDataUrlToFile(dataUrl, outPath) {
  const match = /^data:[^;]+;base64,(.+)$/.exec(dataUrl || '');
  if (!match) return null;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, Buffer.from(match[1], 'base64'));
  return outPath;
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    version: '3.0.0',
    phase: activePhase,
    lowRamSequentialLock: true
  });
});

app.post('/api/flow/pause', (_req, res) => {
  flow.pause();
  res.json({ ok: true, paused: true });
});

app.post('/api/flow/resume', (_req, res) => {
  flow.resume();
  res.json({ ok: true, paused: false });
});

/**
 * Free Microsoft Edge Neural TTS (Zero API Key!)
 */
function resolveServerEdgeVoice(videoLanguage = 'bn', voiceGender = 'Male') {
  const isFemale = String(voiceGender).toLowerCase() === 'female';
  const map = {
    bn: isFemale ? 'bn-IN-TanishaaNeural' : 'bn-IN-BashkarNeural',
    hi: isFemale ? 'hi-IN-SwaraNeural' : 'hi-IN-MadhurNeural',
    'en-IN': isFemale ? 'en-IN-NeerjaNeural' : 'en-IN-PrabhatNeural',
    'en-US': isFemale ? 'en-US-AvaNeural' : 'en-US-AndrewNeural',
    ta: isFemale ? 'ta-IN-PallaviNeural' : 'ta-IN-ValluvarNeural',
    te: isFemale ? 'te-IN-ShrutiNeural' : 'te-IN-MohanNeural',
    mr: isFemale ? 'mr-IN-AarohiNeural' : 'mr-IN-ManoharNeural',
    es: isFemale ? 'es-ES-ElviraNeural' : 'es-ES-AlvaroNeural'
  };
  return map[videoLanguage] || (isFemale ? 'en-US-AvaNeural' : 'en-US-AndrewNeural');
}

app.post('/api/tts/edge', async (req, res) => {
  try {
    const { text, voice, video_language = 'bn', voice_gender = 'Male', speed = 1.12 } = req.body || {};
    if (!text?.trim()) {
      return res.status(400).json({ error: 'text is required' });
    }
    const resolvedVoice = voice || resolveServerEdgeVoice(video_language, voice_gender);
    const tts = new MsEdgeTTS();
    await tts.setMetadata(resolvedVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const pct = Math.round((Math.max(0.85, Math.min(1.35, Number(speed) || 1.12)) - 1) * 100);
    const rateStr = pct >= 0 ? `+${pct}%` : `${pct}%`;

    const { audioStream } = tts.toStream(text, { rate: rateStr });
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    const audioBuf = Buffer.concat(chunks);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.send(audioBuf);
  } catch (err) {
    res.status(500).json({ error: `Edge TTS error: ${err.message}` });
  }
});

/**
 * Convert a static image (Pollinations/NASA/Wikimedia) into a Ken Burns motion clip
 */
app.post('/api/ffmpeg/image-to-clip', async (req, res) => {
  try {
    const { projectId, sceneNumber, imageDataUrl, durationSeconds = 7.5 } = req.body || {};
    if (!projectId || !sceneNumber || !imageDataUrl) {
      return res.status(400).json({ error: 'projectId, sceneNumber, and imageDataUrl are required' });
    }
    const projectDir = path.join(PROJECTS_ROOT, projectId);
    const imgPath = decodeDataUrlToFile(imageDataUrl, path.join(projectDir, 'refs', `kenburns_${sceneNumber}.png`));
    const outClip = path.join(projectDir, 'clips', `scene_${String(sceneNumber).padStart(3, '0')}.mp4`);
    fs.mkdirSync(path.dirname(outClip), { recursive: true });
    await imageToKenBurnsClip({ imagePath: imgPath, outClipPath: outClip, durationSeconds });
    res.json({ ok: true, clipPath: outClip });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * MCP Bridge Endpoints (Flow MCP / FFmpeg MCP / Playwright MCP)
 */
app.get('/api/mcp/servers', (_req, res) => {
  res.json(loadMcpServersConfig());
});

app.post('/api/mcp/tools', async (req, res) => {
  try {
    const { serverKey = 'flow' } = req.body || {};
    const result = await callMcpStdio({ serverKey, method: 'tools/list' });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/mcp/call', async (req, res) => {
  try {
    const { serverKey = 'flow', toolName, args = {} } = req.body || {};
    if (!toolName) return res.status(400).json({ error: 'toolName is required' });
    broadcast('mcp', `Calling MCP ${serverKey}.${toolName}...`);
    const result = await callMcpStdio({
      serverKey,
      method: 'tools/call',
      params: { name: toolName, arguments: args },
      timeoutMs: 60000
    });
    broadcast('mcp', `MCP ${serverKey}.${toolName} completed.`);
    res.json(result);
  } catch (err) {
    broadcast('error', `MCP error: ${err.message}`);
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/flow/queue-scene', async (req, res) => {
  if (activePhase === 'PHASE_3_FFMPEG') {
    return res.status(409).json({ error: 'FFmpeg encoding is active. Sequential lock prevents concurrent Flow AI.' });
  }
  const { projectId, scene } = req.body;
  if (!projectId || !scene) {
    return res.status(400).json({ error: 'projectId and scene are required' });
  }
  const projectDir = path.join(PROJECTS_ROOT, projectId);
  activePhase = 'PHASE_2_FLOW_AI';
  res.json({ status: 'queued', sceneNumber: scene.sceneNumber });

  try {
    await flow.generateSceneClip({ scene, projectDir });
  } catch (err) {
    broadcast('error', `Scene #${scene.sceneNumber} failed: ${err.message}`);
  } finally {
    await flow.disconnect();
    activePhase = 'IDLE';
  }
});

/**
 * Mode 1: Long Movie Autopilot (Sequential 8GB-RAM Safe Phases)
 */
app.post('/api/autopilot/movie-run', async (req, res) => {
  if (activePhase !== 'IDLE') {
    return res.status(409).json({ error: `Bridge busy in ${activePhase}` });
  }
  const { projectId, aspectRatio = '16:9', format = 'movie', videoLanguage = 'bn', videoEngineMode = 'auto_hybrid', wanColabUrl = '', burnSubtitles = false, karaokeCaptions = true, autoBgm = 'none', removeWatermark = false, colorGrade = 'none', srtContent = '', scenes = [], refImages = {}, audioFiles = {} } = req.body;
  if (!projectId || !scenes.length) {
    return res.status(400).json({ error: 'projectId and scenes are required' });
  }

  const jobId = `job_${Date.now()}`;
  const projectDir = path.join(PROJECTS_ROOT, projectId);
  fs.mkdirSync(projectDir, { recursive: true });
  res.json({ status: 'started', jobId });

  (async () => {
    try {
      // PHASE 1: Save & scan all audio files
      activePhase = 'PHASE_1_AUDIO';
      broadcast('phase', 'Phase 1: Scanning Audio-First durations via ffprobe...');
      const savedAudioPaths = [];
      for (const [beatId, dataUrl] of Object.entries(audioFiles)) {
        const p = decodeDataUrlToFile(dataUrl, path.join(projectDir, 'audio', `${beatId}.wav`));
        if (p) {
          const dur = await probeAudioDuration(p).catch(() => 0);
          broadcast('audio', `${beatId} measured duration: ${dur}s`);
          savedAudioPaths.push(p);
        }
      }
      const srtPath = path.join(projectDir, 'subtitles.srt');
      if (srtContent) fs.writeFileSync(srtPath, srtContent, 'utf-8');

      const refPaths = [];
      for (const [refId, dataUrl] of Object.entries(refImages)) {
        const p = decodeDataUrlToFile(dataUrl, path.join(projectDir, 'refs', `${refId}.png`));
        if (p) refPaths.push(p);
      }

      // PHASE 2: Flow AI generation & Last-Frame Extraction
      activePhase = 'PHASE_2_FLOW_AI';
      broadcast('phase', `Phase 2: Generating ${scenes.length} clips in Google Flow AI...`);
      const clipMapByPart = {};
      let prevLastFrame = null;

      for (let idx = 0; idx < scenes.length; idx++) {
        const sc = scenes[idx];
        const partNum = sc.partNumber || 1;
        const promptText = sc.i2vPrompt || sc.prompt || sc.imagePrompt || '';
        const decision = classifySceneEngine({
          prompt: promptText,
          engineOverride: sc.engineOverride || 'auto',
          mode: videoEngineMode,
          sceneIndex: idx
        });

        clipMapByPart[partNum] = clipMapByPart[partNum] || [];
        if (decision.engine === 'wan') {
          broadcast('phase', `Scene ${sc.sceneId || idx + 1}: Routing to Wan 2.1 Colab Free (0 credits) — ${decision.reason}`);
          const wanOutPath = path.join(projectDir, `part_${partNum}`, 'clips', `scene_${sc.sceneId || String(idx + 1).padStart(2, '0')}.mp4`);
          const wanRes = await generateWanClip({
            wanColabUrl,
            prompt: promptText,
            refImagePath: prevLastFrame || refPaths[0] || null,
            aspectRatio,
            durationSec: sc.durationSec || 5,
            outPath: wanOutPath,
            logger: (m) => broadcast('log', m)
          });
          if (wanRes.video_path) {
            prevLastFrame = wanRes.last_frame_path || prevLastFrame;
            clipMapByPart[partNum].push(wanRes.video_path);
          } else {
            broadcast('log', `[Wan 2.1 Warning] ${wanRes.reason} — falling back to Flow.`);
            const result = await flow.generateSceneClip({ scene: sc, projectDir, refImagePaths: refPaths, lastFramePath: prevLastFrame, aspectRatio });
            prevLastFrame = result.lastFramePath || prevLastFrame;
            if (result.videoPath) clipMapByPart[partNum].push(result.videoPath);
          }
        } else {
          const result = await flow.generateSceneClip({
            scene: sc,
            projectDir,
            refImagePaths: refPaths,
            lastFramePath: prevLastFrame,
            aspectRatio
          });
          prevLastFrame = result.lastFramePath || prevLastFrame;
          if (result.videoPath) clipMapByPart[partNum].push(result.videoPath);
        }
      }

      // Release Chrome CDP before starting FFmpeg!
      await flow.disconnect();

      // PHASE 3: Sequential Low-RAM FFmpeg Assembly
      activePhase = 'PHASE_3_FFMPEG';
      broadcast('phase', 'Phase 3: Running low-RAM FFmpeg Part-by-Part assembly...');
      const partFinals = [];
      for (const [partNum, clips] of Object.entries(clipMapByPart)) {
        const out = await assemblePart({
          projectDir,
          partNumber: Number(partNum),
          clipPaths: clips,
          narrationAudioPaths: savedAudioPaths,
          srtPath,
          burnSubtitles,
          karaokeCaptions,
          autoBgm,
          removeWatermark,
          normalizeLoudness: true,
          colorGrade,
          format,
          videoLanguage,
          logger: (m) => broadcast('ffmpeg', m)
        });
        partFinals.push(out);
      }

      if (partFinals.length > 1) {
        await mergeAllParts({ projectDir, partFiles: partFinals, logger: (m) => broadcast('ffmpeg', m) });
      }
      broadcast('done', 'Movie Autopilot complete!');
    } catch (err) {
      broadcast('error', `Movie Autopilot error: ${err.message}`);
    } finally {
      await flow.disconnect();
      activePhase = 'IDLE';
    }
  })();
});

/**
 * Mode 2: Daily Hands-Free Video Factory
 */
app.post('/api/autopilot/daily-run', async (req, res) => {
  if (activePhase !== 'IDLE') {
    return res.status(409).json({ error: `Bridge busy in ${activePhase}` });
  }
  const { privacyStatus = 'private', telegramBotToken, telegramChatId, n8nWebhookUrl } = req.body || {};
  res.json({ status: 'started', mode: 'daily-hands-free-factory', privacyStatus });

  (async () => {
    try {
      const trendsPath = path.resolve('../frontend/public/data/daily_trends.json');
      let trends;
      if (fs.existsSync(trendsPath)) {
        trends = JSON.parse(fs.readFileSync(trendsPath, 'utf-8'));
      } else {
        const remoteUrl =
          process.env.DAILY_TRENDS_URL ||
          'https://telegramfile711410.github.io/ai-cinema-studio/data/daily_trends.json';
        const r = await fetch(remoteUrl);
        if (!r.ok) {
          throw new Error(`daily_trends.json not found locally or at ${remoteUrl} (${r.status})`);
        }
        trends = await r.json();
      }
      const topTopic = trends?.topics?.[0];
      if (!topTopic) throw new Error('No topics found in daily_trends.json');

      broadcast('daily', `Picked #1 daily outlier: ${topTopic.movieConceptTitle || topTopic.sourceTitle}`);

      if (n8nWebhookUrl) {
        await fetch(n8nWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'daily_factory_started', topic: topTopic })
        }).catch(() => {});
      }

      if (telegramBotToken && telegramChatId) {
        await fetch(`https://api.telegram.org/bot${telegramBotToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: telegramChatId,
            text: `AI Cinema Daily Factory triggered for: ${topTopic.movieConceptTitle || topTopic.sourceTitle} (Draft: ${privacyStatus})`
          })
        }).catch(() => {});
      }
    } catch (err) {
      broadcast('error', `Daily Factory error: ${err.message}`);
    } finally {
      activePhase = 'IDLE';
    }
  })();
});

/**
 * YouTube OAuth2 & Private/Unlisted Draft Uploader
 */
app.get('/api/youtube/auth-url', (_req, res) => {
  try {
    const auth = getOAuthClient();
    const url = auth.generateAuthUrl({
      access_type: 'offline',
      scope: ['https://www.googleapis.com/auth/youtube.upload']
    });
    res.json({ url });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/oauth2callback', async (req, res) => {
  try {
    const auth = getOAuthClient();
    const { tokens } = await auth.getToken(String(req.query.code || ''));
    fs.writeFileSync(path.resolve('oauth-tokens.json'), JSON.stringify(tokens, null, 2));
    res.send('YouTube OAuth authorized! You may close this tab and return to AI Cinema Studio.');
  } catch (err) {
    res.status(500).send(`OAuth error: ${err.message}`);
  }
});

app.get('/api/projects/:projectId/video', (req, res) => {
  const outputDir = path.join(PROJECTS_ROOT, req.params.projectId, 'output');
  const movieFinal = path.join(outputDir, 'movie_final.mp4');
  const part1Final = path.join(outputDir, 'part_1_final.mp4');
  const target = fs.existsSync(movieFinal) ? movieFinal : part1Final;
  if (!fs.existsSync(target)) {
    return res.status(404).json({ error: 'Rendered video not found yet for this project.' });
  }
  res.sendFile(target);
});

app.post('/api/wan/classify', (req, res) => {
  const { scenes = [], mode = 'auto_hybrid', creditsPerFlowClip = 8 } = req.body || {};
  const plan = classifySceneBatch(scenes, mode);
  const flowCount = plan.filter((p) => p.engine === 'flow').length;
  const wanCount = plan.filter((p) => p.engine === 'wan').length;
  res.json({
    mode,
    totalScenes: plan.length,
    flowScenes: flowCount,
    wanScenes: wanCount,
    estimatedFlowCredits: flowCount * creditsPerFlowClip,
    creditsSavedByWan: wanCount * creditsPerFlowClip,
    plan
  });
});

app.post('/api/youtube/upload-draft', async (req, res) => {
  try {
    const { projectId, title, description, tags, privacyStatus = 'private' } = req.body;
    const outputDir = path.join(PROJECTS_ROOT, projectId, 'output');
    const movieFinal = path.join(outputDir, 'movie_final.mp4');
    const part1Final = path.join(outputDir, 'part_1_final.mp4');
    const videoPath = fs.existsSync(movieFinal) ? movieFinal : part1Final;

    const result = await uploadYouTubeDraft({
      videoPath,
      title,
      description,
      tags,
      privacyStatus,
      logger: (m) => broadcast('youtube', m)
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`Universal AI Cinema Bridge Server running at http://localhost:${PORT}`);
});
