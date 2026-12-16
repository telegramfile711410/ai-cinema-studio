import { loadSettings } from '../db/settingsStore';
import { generateSrtFromBeats } from './audioService';

export function getBridgeUrl() {
  const settings = loadSettings();
  return (settings.BRIDGE_URL || 'http://localhost:3456').replace(/\/+$/, '');
}

export async function checkBridgeHealth() {
  try {
    const res = await fetch(`${getBridgeUrl()}/api/health`, {
      method: 'GET',
      signal: AbortSignal.timeout(2500)
    });
    if (!res.ok) return { online: false };
    const data = await res.json();
    return { online: true, ...data };
  } catch {
    return { online: false };
  }
}

export function connectBridgeWebSocket(onMessage, onStatusChange) {
  const httpUrl = getBridgeUrl();
  const wsUrl = httpUrl.replace(/^http/, 'ws');
  const ws = new WebSocket(wsUrl);

  ws.onopen = () => onStatusChange?.(true);
  ws.onclose = () => onStatusChange?.(false);
  ws.onerror = () => onStatusChange?.(false);
  ws.onmessage = (evt) => {
    try {
      const msg = JSON.parse(evt.data);
      onMessage?.(msg);
    } catch {
      onMessage?.({ type: 'log', message: evt.data });
    }
  };
  return ws;
}

export async function bridgePost(path, body) {
  const res = await fetch(`${getBridgeUrl()}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Bridge error (${res.status})`);
  }
  return data;
}

/**
 * Download helper for Offline / Cloud-Only Fallback Mode
 */
export function triggerTextDownload(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadFlowManifest(project) {
  const manifest = {
    projectId: project.id,
    title: project.stage1?.title || project.title,
    genre: project.genre,
    aspectRatio: project.aspectRatio,
    targetPlatform: project.targetPlatform,
    bibleLocks: project.stage3,
    scenes: (project.scenes || []).map((s) => ({
      sceneNumber: s.sceneNumber,
      partNumber: s.partNumber,
      durationSeconds: s.durationSeconds,
      imagePrompt: s.imagePrompt,
      i2vPrompt: s.i2vPrompt,
      plannedExitState: s.plannedExitState
    }))
  };
  triggerTextDownload(`${project.id}_flow_manifest.json`, JSON.stringify(manifest, null, 2), 'application/json');
}

export function downloadSrtSubtitles(project) {
  const srt = project.srtContent || generateSrtFromBeats(project.audioBeats || []);
  triggerTextDownload(`${project.id}_subtitles.srt`, srt, 'text/plain');
}

export function downloadSeoKit(project) {
  const seo = project.stage8 || {};
  const txt = [
    `TITLES:\n${(seo.titleOptions || []).join('\n')}`,
    `\nDESCRIPTION:\n${seo.description || ''}`,
    `\nTAGS:\n${(seo.tags || []).join(', ')}`,
    `\nTHUMBNAIL PROMPT:\n${seo.thumbnailPrompt || ''}`
  ].join('\n');
  triggerTextDownload(`${project.id}_youtube_seo.txt`, txt, 'text/plain');
}

export function downloadFfmpegScripts(project) {
  const scenes = project.scenes || [];
  const concatLines = scenes.map((s) => `file 'scene_${String(s.sceneNumber).padStart(3, '0')}.mp4'`).join('\n');

  const bat = `@echo off
REM Universal AI Cinema Studio - Offline FFmpeg Render Script (Windows)
(
${scenes.map((s) => `echo file 'scene_${String(s.sceneNumber).padStart(3, '0')}.mp4'`).join('\n')}
) > concat_list.txt
ffmpeg -y -f concat -safe 0 -i concat_list.txt -i narration.mp3 -c:v copy -c:a aac -shortest "${project.id}_final.mp4"
echo Done!
`;

  const sh = `#!/usr/bin/env bash
# Universal AI Cinema Studio - Offline FFmpeg Render Script (Mac/Linux)
cat << 'EOF' > concat_list.txt
${concatLines}
EOF
ffmpeg -y -f concat -safe 0 -i concat_list.txt -i narration.mp3 -c:v copy -c:a aac -shortest "${project.id}_final.mp4"
echo "Done!"
`;

  triggerTextDownload(`${project.id}_render.bat`, bat, 'text/plain');
  triggerTextDownload(`${project.id}_render.sh`, sh, 'text/plain');
}
