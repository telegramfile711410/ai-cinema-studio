import { loadSettings, resolveVideoLanguageInfo } from '../db/settingsStore';

export async function measureAudioBlobDuration(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    return +decoded.duration.toFixed(2);
  } finally {
    await ctx.close();
  }
}

export function estimateSpeechDuration(text, speedMultiplier = 1.12) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 6;
  const baseWordsPerSec = 2.3;
  const effectiveWps = baseWordsPerSec * Math.max(0.85, Math.min(1.35, Number(speedMultiplier) || 1.12));
  return Math.max(4, +(words / effectiveWps).toFixed(1));
}

export function computeRequiredClips(durationSeconds, targetClipSeconds = 7.5) {
  const d = Math.max(1, Number(durationSeconds) || 7.5);
  return Math.max(1, Math.ceil(d / targetClipSeconds));
}

/**
 * Generate TTS audio using selected provider ('edge' | 'gemini' | 'elevenlabs').
 * Automatically resolves Edge TTS voice from videoLanguage + voiceGender if voiceOverride is not set.
 */
export async function generateBeatTtsAudio(
  text,
  speedMultiplier = 1.12,
  providerOverride,
  voiceOverride,
  { videoLanguage = 'bn', voiceGender = 'Male', customLanguage = '' } = {}
) {
  const settings = loadSettings();
  const provider = providerOverride || settings.TTS_PROVIDER || 'edge';

  if (provider === 'edge') {
    const bridgeUrl = (settings.BRIDGE_URL || 'http://localhost:3456').replace(/\/+$/, '');
    const langInfo = resolveVideoLanguageInfo(videoLanguage, voiceGender, customLanguage);
    const voice = voiceOverride || langInfo.voice || settings.EDGE_VOICE_ID || 'bn-IN-BashkarNeural';
    const res = await fetch(`${bridgeUrl}/api/tts/edge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        voice,
        video_language: videoLanguage,
        voice_gender: voiceGender,
        speed: speedMultiplier
      })
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || `Edge TTS via Bridge failed (${res.status}). Make sure bridge-server is running.`
      );
    }
    return await res.blob();
  }

  if (provider === 'elevenlabs' || (provider !== 'gemini' && settings.ELEVENLABS_API_KEY?.trim())) {
    if (!settings.ELEVENLABS_API_KEY?.trim()) {
      throw new Error('ELEVENLABS_API_KEY is missing in Settings.');
    }
    const voiceId = settings.ELEVENLABS_VOICE_ID?.trim() || '21m00Tcm4TlvDq8ikWAM';
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': settings.ELEVENLABS_API_KEY.trim()
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          speed: Math.max(0.85, Math.min(1.35, Number(speedMultiplier) || 1.12))
        }
      })
    });
    if (!res.ok) {
      throw new Error(`ElevenLabs TTS failed (${res.status}): ${await res.text()}`);
    }
    return await res.blob();
  }

  const apiKey = settings.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Configure GEMINI_API_KEY in Settings (or use Free Edge TTS with bridge-server).');
  }
  const ttsModel = settings.TTS_MODEL_ID?.trim() || 'gemini-2.5-flash-preview-tts';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(ttsModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: `Read naturally at ${speedMultiplier}x pace: ${text}` }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } }
        }
      }
    })
  });

  if (!res.ok) {
    throw new Error(`Gemini TTS failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inlineData?.data) {
    throw new Error('Gemini TTS returned no inline audio data.');
  }
  const binary = atob(inlineData.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: inlineData.mimeType || 'audio/wav' });
}

function formatSrtTime(totalSeconds) {
  const ms = Math.round((totalSeconds % 1) * 1000);
  const whole = Math.floor(totalSeconds);
  const s = whole % 60;
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function generateSrtFromBeats(beats = []) {
  let cursor = 0;
  const lines = [];
  beats.forEach((beat, idx) => {
    const dur = Number(beat.measuredDuration || beat.estimatedSeconds || 8);
    const start = cursor;
    const end = cursor + dur;
    cursor = end;
    lines.push(`${idx + 1}`);
    lines.push(`${formatSrtTime(start)} --> ${formatSrtTime(end)}`);
    lines.push((beat.narrationText || '').trim());
    lines.push('');
  });
  return lines.join('\n');
}

/**
 * Generate punchy 2-4 word phrase-level SRT captions optimized for vertical 9:16 Shorts.
 */
export function generateShortsPhraseSrt(beats = [], wordsPerChunk = 3) {
  let cursor = 0;
  let index = 1;
  const lines = [];

  for (const beat of beats) {
    const dur = Math.max(1, Number(beat.measuredDuration || beat.estimatedSeconds || 6));
    const words = (beat.narrationText || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    const chunks = [];
    for (let i = 0; i < words.length; i += wordsPerChunk) {
      chunks.push(words.slice(i, i + wordsPerChunk).join(' '));
    }
    const perChunkDur = dur / chunks.length;
    for (const chunk of chunks) {
      const start = cursor;
      const end = cursor + perChunkDur;
      cursor = end;
      lines.push(`${index++}`);
      lines.push(`${formatSrtTime(start)} --> ${formatSrtTime(end)}`);
      lines.push(chunk);
      lines.push('');
    }
  }
  return lines.join('\n');
}
