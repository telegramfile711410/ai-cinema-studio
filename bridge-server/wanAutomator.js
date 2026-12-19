import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const ACTION_KEYWORDS_RE =
  /\b(battle|combat|fight|fighting|sword|khadga|blade|slash|slice|strike|striking|hit|punch|kick|blood|crimson\s+drop|wound|arrow|trident|mace|spear|war|army|horde|clones|explosion|blast|crash|leap|lunges|charge|charging|chase|chasing|tandava|fury|destroy|smashing|roar|firestorm|lightning\s+strike|impact)\b/i;

/**
 * Decide whether a scene should run on Google Flow or Wan 2.1 (Colab Free).
 * Respects manual overrides (`scene.engineOverride`), global mode, and action-filter heuristics.
 */
export function classifySceneEngine({
  prompt = '',
  engineOverride = 'auto',
  mode = 'auto_hybrid',
  sceneIndex = 0
} = {}) {
  if (engineOverride === 'wan') {
    return { engine: 'wan', reason: 'Manual override: Wan 2.1 Colab (0 credits)' };
  }
  if (engineOverride === 'flow') {
    return { engine: 'flow', reason: 'Manual override: Google Flow' };
  }
  if (mode === 'wan_only') {
    return { engine: 'wan', reason: '100% Wan 2.1 Free Mode (0 Flow video credits)' };
  }
  if (mode === 'flow_only') {
    return { engine: 'flow', reason: '100% Google Flow Mode' };
  }

  // Auto Smart Hybrid:
  // 1. Heavy combat/action/blood/horde scenes go to Wan 2.1 (avoids Flow violence filter & saves credits)
  if (ACTION_KEYWORDS_RE.test(prompt)) {
    return {
      engine: 'wan',
      reason: 'Heavy action/combat detected → Wan 2.1 Colab (0 credits, no action filter)'
    };
  }

  // 2. Character reveals, emotional expressions, dialogue/opening/ending hero shots stay on Google Flow
  return {
    engine: 'flow',
    reason:
      sceneIndex === 0
        ? 'Opening hook hero shot → Google Flow (720p/1080p)'
        : 'Character/atmospheric shot → Google Flow (720p/1080p)'
  };
}

export function classifySceneBatch(scenes = [], mode = 'auto_hybrid') {
  return scenes.map((sc, idx) => {
    const prompt = sc.i2vPrompt || sc.prompt || sc.imagePrompt || '';
    const decision = classifySceneEngine({
      prompt,
      engineOverride: sc.engineOverride || 'auto',
      mode,
      sceneIndex: idx
    });
    return {
      sceneId: sc.sceneId || sc.id || String(idx + 1).padStart(2, '0'),
      engine: decision.engine,
      reason: decision.reason
    };
  });
}

/**
 * Call the user's Google Colab Wan 2.1 FastAPI + Cloudflare Tunnel endpoint
 * using a Flow 0-credit reference image + English prompt, and save the MP4 locally.
 */
export async function generateWanClip({
  wanColabUrl,
  prompt,
  refImagePath = null,
  aspectRatio = '16:9',
  durationSec = 5,
  outPath,
  logger = console.error
}) {
  const baseUrl = String(wanColabUrl || process.env.WAN_COLAB_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return {
      status: 'PAUSED_NEEDS_USER_ACTION',
      reason: 'Wan 2.1 Colab Tunnel URL is not configured.',
      next_step:
        'Run the Wan2_1_Colab_Bridge cell in Google Colab and paste the trycloudflare.com URL (or set WAN_COLAB_URL).'
    };
  }

  let imageB64 = null;
  if (refImagePath && fs.existsSync(refImagePath)) {
    imageB64 = fs.readFileSync(refImagePath).toString('base64');
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  logger(`[Wan 2.1] Sending scene to ${baseUrl}/generate (${aspectRatio}, ${durationSec}s)...`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10 * 60 * 1000); // 10 min max for T4 GPU
  try {
    const resp = await fetch(`${baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        prompt,
        image_b64: imageB64,
        aspect_ratio: aspectRatio,
        duration_sec: durationSec
      })
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      return {
        status: 'PAUSED_NEEDS_USER_ACTION',
        reason: `Wan 2.1 Colab returned HTTP ${resp.status}: ${errText.slice(0, 200)}`,
        next_step: 'Verify your Google Colab runtime is still active and re-run.'
      };
    }

    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length < 10000) {
      return {
        status: 'PAUSED_NEEDS_USER_ACTION',
        reason: 'Wan 2.1 Colab returned an empty or invalid video file.',
        next_step: 'Check Colab cell logs for VRAM/OOM errors.'
      };
    }

    fs.writeFileSync(outPath, buf);
    const lastFramePath = outPath.replace(/\.mp4$/i, '_last.png');
    await execFileAsync('ffmpeg', ['-y', '-sseof', '-0.1', '-i', outPath, '-vframes', '1', lastFramePath]).catch(
      () => {}
    );

    return {
      status: 'OK',
      engine: 'wan_2_1_colab',
      credits_used: 0,
      video_path: outPath,
      last_frame_path: fs.existsSync(lastFramePath) ? lastFramePath : null
    };
  } catch (err) {
    return {
      status: 'PAUSED_NEEDS_USER_ACTION',
      reason: `Could not reach Wan 2.1 Colab at ${baseUrl}: ${err.message}`,
      next_step: 'Start the Colab Bridge cell and ensure the tunnel URL is active.'
    };
  } finally {
    clearTimeout(timer);
  }
}
