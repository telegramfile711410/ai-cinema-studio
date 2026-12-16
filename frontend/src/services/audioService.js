import { loadSettings } from '../db/settingsStore';

/**
 * Measure exact audio duration in seconds from a Blob using Web Audio API.
 */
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

/**
 * Estimate spoken duration from word count + configurable speed multiplier (0.85x - 1.35x, default 1.12x).
 */
export function estimateSpeechDuration(text, speedMultiplier = 1.12) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 6;
  const baseWordsPerSec = 2.3;
  const effectiveWps = baseWordsPerSec * Math.max(0.85, Math.min(1.35, Number(speedMultiplier) || 1.12));
  return Math.max(4, +(words / effectiveWps).toFixed(1));
}

/**
 * Compute exact required video clip count (~7.5s per clip) so audio & video never drift.
 */
export function computeRequiredClips(durationSeconds, targetClipSeconds = 7.5) {
  const d = Math.max(1, Number(durationSeconds) || 7.5);
  return Math.max(1, Math.ceil(d / targetClipSeconds));
}

/**
 * Generate TTS audio via ElevenLabs or Gemini TTS (if configured).
 * Returns an audio Blob.
 */
export async function generateBeatTtsAudio(text, speedMultiplier = 1.12) {
  const settings = loadSettings();

  // Prefer ElevenLabs if API key is provided
  if (settings.ELEVENLABS_API_KEY?.trim()) {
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

  // Fallback to Gemini TTS model
  const apiKey = settings.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Configure ELEVENLABS_API_KEY or GEMINI_API_KEY in Settings to generate TTS.');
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

/**
 * Format seconds to SRT timestamp (HH:MM:SS,mmm).
 */
function formatSrtTime(totalSeconds) {
  const ms = Math.round((totalSeconds % 1) * 1000);
  const whole = Math.floor(totalSeconds);
  const s = whole % 60;
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

/**
 * Auto-generate timed .srt subtitle text from Stage 4 audio beats.
 */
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
