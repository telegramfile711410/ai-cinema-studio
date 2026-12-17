import React, { useState } from 'react';
import { Volume2, Upload, Clock, Film, Sparkles, Lock } from 'lucide-react';
import {
  computeRequiredClips,
  estimateSpeechDuration,
  generateBeatTtsAudio,
  measureAudioBlobDuration
} from '../services/audioService';
import { saveMediaBlob } from '../db/cinemaDb';
import { EDGE_VOICES, resolveVideoLanguageInfo, loadSettings, saveSettings } from '../db/settingsStore';
import VideoLanguageSelector from './VideoLanguageSelector';

export default function AudioFirstPlanner({
  project,
  beats = [],
  speedMultiplier = 1.12,
  onChangeSpeed,
  onUpdateBeats,
  onApproveAndLock,
  isLocked
}) {
  const [busyBeatId, setBusyBeatId] = useState(null);
  const [ttsProvider, setTtsProvider] = useState(() => loadSettings().TTS_PROVIDER || 'edge');
  const [edgeVoice, setEdgeVoice] = useState(() => {
    const info = resolveVideoLanguageInfo(project?.videoLanguage || 'bn', project?.voiceGender || 'Male');
    return info.voice || loadSettings().EDGE_VOICE_ID || 'bn-IN-BashkarNeural';
  });
  const [error, setError] = useState('');

  const handleSpeedChange = (val) => {
    const speed = Number(val);
    onChangeSpeed(speed);
    const updated = beats.map((b) => {
      if (b.hasAudioFile) return b;
      const est = estimateSpeechDuration(b.narrationText, speed);
      return {
        ...b,
        estimatedSeconds: est,
        requiredClips: computeRequiredClips(est)
      };
    });
    onUpdateBeats(updated);
  };

  const handleUploadAudio = async (beat, file) => {
    if (!file) return;
    setError('');
    setBusyBeatId(beat.beatId);
    try {
      const duration = await measureAudioBlobDuration(file);
      await saveMediaBlob({
        id: `${project.id}:audio_beat:${beat.beatId}`,
        projectId: project.id,
        kind: 'audio_beat',
        refId: beat.beatId,
        blob: file,
        fileName: file.name
      });
      const updated = beats.map((b) =>
        b.beatId === beat.beatId
          ? {
              ...b,
              measuredDuration: duration,
              hasAudioFile: true,
              requiredClips: computeRequiredClips(duration)
            }
          : b
      );
      onUpdateBeats(updated);
    } catch (err) {
      setError(`Audio decode error: ${err.message}`);
    } finally {
      setBusyBeatId(null);
    }
  };

  const handleGenerateTts = async (beat) => {
    setError('');
    setBusyBeatId(beat.beatId);
    try {
      const blob = await generateBeatTtsAudio(beat.narrationText, speedMultiplier, ttsProvider, edgeVoice, {
        videoLanguage: project?.videoLanguage || 'bn',
        voiceGender: project?.voiceGender || 'Male',
        customLanguage: project?.customLanguage || ''
      });
      const duration = await measureAudioBlobDuration(blob);
      await saveMediaBlob({
        id: `${project.id}:audio_beat:${beat.beatId}`,
        projectId: project.id,
        kind: 'audio_beat',
        refId: beat.beatId,
        blob,
        fileName: `${beat.beatId}.mp3`
      });
      const updated = beats.map((b) =>
        b.beatId === beat.beatId
          ? {
              ...b,
              measuredDuration: duration,
              hasAudioFile: true,
              requiredClips: computeRequiredClips(duration)
            }
          : b
      );
      onUpdateBeats(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyBeatId(null);
    }
  };

  const totalClips = beats.reduce(
    (sum, b) => sum + (b.requiredClips || computeRequiredClips(b.measuredDuration || b.estimatedSeconds)),
    0
  );
  const totalSec = beats.reduce((sum, b) => sum + Number(b.measuredDuration || b.estimatedSeconds || 8), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border bg-cinema-bg/70 p-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Audio-First Beat Sync Engine</h3>
          <p className="text-xs text-zinc-400">
            Generate free neural speech via Edge TTS (or Gemini/ElevenLabs) & measure exact durations before video clips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={ttsProvider}
            onChange={(e) => {
              setTtsProvider(e.target.value);
              saveSettings({ TTS_PROVIDER: e.target.value });
            }}
            className="rounded-lg border border-cinema-border bg-cinema-card px-2.5 py-1.5 text-xs text-white"
          >
            <option value="edge">Free Edge TTS (No Key)</option>
            <option value="gemini">Gemini TTS</option>
            <option value="elevenlabs">ElevenLabs TTS</option>
          </select>

          {ttsProvider === 'edge' && (
            <select
              value={edgeVoice}
              onChange={(e) => {
                setEdgeVoice(e.target.value);
                saveSettings({ EDGE_VOICE_ID: e.target.value });
              }}
              className="max-w-[200px] rounded-lg border border-cinema-border bg-cinema-card px-2.5 py-1.5 text-xs text-white"
            >
              {EDGE_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs text-zinc-300">Speed: {speedMultiplier}x</span>
            <input
              type="range"
              min="0.85"
              max="1.35"
              step="0.01"
              value={speedMultiplier}
              onChange={(e) => handleSpeedChange(e.target.value)}
              className="w-24 accent-cyan-400"
            />
          </div>

          <div className="rounded-lg border border-cinema-border bg-cinema-card px-3 py-1.5 text-xs">
            <span className="font-semibold text-white">{totalSec.toFixed(1)}s</span>
            <span className="mx-1.5 text-zinc-600">|</span>
            <span className="font-semibold text-cinema-cyan">{totalClips} Clips</span>
          </div>

          <button
            onClick={onApproveAndLock}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
              isLocked
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'bg-cinema-accent text-black hover:bg-amber-400'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            {isLocked ? 'Stage 4 Locked' : 'Approve & Lock Audio'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>
      )}

      <div className="space-y-3">
        {beats.map((beat, idx) => {
          const dur = beat.measuredDuration || beat.estimatedSeconds || 8;
          const clips = beat.requiredClips || computeRequiredClips(dur);
          return (
            <div key={beat.beatId} className="rounded-xl border border-cinema-border bg-cinema-card p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs font-mono text-cinema-accent">
                    {beat.beatId}
                  </span>
                  <span className="text-xs font-medium text-zinc-300">Speaker: {beat.speaker}</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 text-zinc-300">
                    <Clock className="h-3.5 w-3.5 text-cinema-cyan" />
                    {dur}s {beat.hasAudioFile ? '(Measured)' : '(Est.)'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-cinema-cyan/15 px-2 py-0.5 font-semibold text-cinema-cyan">
                    <Film className="h-3.5 w-3.5" />
                    {clips} Clip(s)
                  </span>
                </div>
              </div>

              <textarea
                rows={2}
                disabled={isLocked}
                value={beat.narrationText}
                onChange={(e) => {
                  const next = beats.map((b, i) =>
                    i === idx
                      ? {
                          ...b,
                          narrationText: e.target.value,
                          estimatedSeconds: b.hasAudioFile
                            ? b.estimatedSeconds
                            : estimateSpeechDuration(e.target.value, speedMultiplier)
                        }
                      : b
                  );
                  onUpdateBeats(next);
                }}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2.5 text-sm text-white focus:border-cinema-accent focus:outline-none disabled:opacity-75"
              />

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <div>
                  <span>BGM: {beat.bgmCue}</span>
                  <span className="mx-2 text-zinc-600">•</span>
                  <span>SFX: {beat.sfxCue}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleGenerateTts(beat)}
                    disabled={busyBeatId === beat.beatId}
                    className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-3 py-1.5 text-xs text-zinc-200 hover:border-cinema-accent disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-cinema-accent" />
                    <Volume2 className="h-3.5 w-3.5" />
                    {busyBeatId === beat.beatId ? 'Generating...' : 'Generate TTS'}
                  </button>
                  <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-3 py-1.5 text-xs text-zinc-200 hover:border-cinema-cyan">
                    <Upload className="h-3.5 w-3.5 text-cinema-cyan" />
                    Upload MP3/WAV
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => handleUploadAudio(beat, e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
