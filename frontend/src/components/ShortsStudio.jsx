import React, { useState } from 'react';
import {
  Zap,
  Sparkles,
  Copy,
  Check,
  Volume2,
  Download,
  Film,
  Image as ImageIcon
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, loadSettings } from '../db/settingsStore';
import { GENRE_RULEBOOKS, CAMERA_MOVEMENTS } from '../presets/cinemaPresets';
import { callGeminiJson } from '../services/geminiService';
import { generateBeatTtsAudio, measureAudioBlobDuration, generateSrtFromBeats } from '../services/audioService';
import { buildPollinationsImageUrl } from '../services/freeMediaService';
import { triggerTextDownload } from '../services/bridgeClient';

const SHORT_DURATIONS = [
  { sec: 15, label: '15s (Ultra-Short)' },
  { sec: 30, label: '30s (Viral Hook)' },
  { sec: 45, label: '45s (Story Short)' },
  { sec: 60, label: '60s (Standard Short)' },
  { sec: 90, label: '90s (Max Reel/Short)' }
];

export default function ShortsStudio({ onSaveToFullStudio }) {
  const [topic, setTopic] = useState('');
  const [genre, setGenre] = useState('Hindu Mythology');
  const [videoLanguage, setVideoLanguage] = useState(() => loadSettings().UI_LANGUAGE || 'bn');
  const [durationSec, setDurationSec] = useState(45);
  const [cameraStyle, setCameraStyle] = useState('FPV Drone Dive');
  const [loading, setLoading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [shortData, setShortData] = useState(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [measuredSec, setMeasuredSec] = useState(null);
  const [scenePreviews, setScenePreviews] = useState({});

  const copyText = async (key, text) => {
    await navigator.clipboard.writeText(text || '');
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  const handleGenerateShort = async (e) => {
    e?.preventDefault();
    if (!topic.trim()) {
      setError('Enter a topic or story idea for your Short video.');
      return;
    }
    setError('');
    setLoading(true);
    setAudioUrl('');
    setMeasuredSec(null);
    setScenePreviews({});

    try {
      const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === videoLanguage) || SUPPORTED_LANGUAGES[0];
      const rulebook = GENRE_RULEBOOKS[genre] || GENRE_RULEBOOKS['Hindu Mythology'];
      const clipCount = Math.max(3, Math.min(10, Math.round(durationSec / 7.5)));

      const prompt = `Create a complete ${durationSec}-second VERTICAL (9:16) YouTube Short / Instagram Reel package.
Topic: "${topic}"
Genre: ${genre}
Video Narration Language: ${langObj.geminiName}
Camera Style: ${cameraStyle}
Genre Lighting & Framing Rulebook: ${rulebook.lightingPromptRule} ${rulebook.framingPromptRule}

STRICT RULES:
1. Write "title", "hookLine", "fullNarration", "youtubeTitle", "youtubeDescription", and each scene's "creativeNote" in ${langObj.geminiName}.
2. Write ALL "imagePrompt" and "i2vPrompt" fields in crisp, copy-ready English tailored for 9:16 vertical framing, and NEVER put spoken narration inside video prompts.
3. Generate exactly ${clipCount} sequential scenes (~${(durationSec / clipCount).toFixed(1)}s each) with Strict 9-Point I2V single-action rules and consistent character appearance.

Return strict JSON:
{
  "title": "string",
  "hookLine": "First 2-second scroll-stopping hook",
  "fullNarration": "Complete spoken narration timed for ${durationSec} seconds",
  "scenes": [
    {
      "sceneNumber": 1,
      "durationSeconds": 7.5,
      "creativeNote": "What happens visually in this shot",
      "imagePrompt": "Vertical 9:16 English T2I prompt",
      "i2vPrompt": "Vertical 9:16 English 9-Point I2V prompt (single clear action)"
    }
  ],
  "youtubeTitle": "Short title with #shorts",
  "youtubeDescription": "Short SEO description",
  "tags": ["shorts", "tag2", "tag3"]
}`;

      const result = await callGeminiJson({ prompt });
      setShortData(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateShortVoice = async () => {
    if (!shortData?.fullNarration) return;
    setError('');
    setTtsLoading(true);
    try {
      const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === videoLanguage) || SUPPORTED_LANGUAGES[0];
      const blob = await generateBeatTtsAudio(
        shortData.fullNarration,
        1.12,
        'edge',
        langObj.defaultEdgeVoice
      );
      const dur = await measureAudioBlobDuration(blob);
      setMeasuredSec(dur);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err.message);
    } finally {
      setTtsLoading(false);
    }
  };

  const handleDownloadSrt = () => {
    if (!shortData?.fullNarration) return;
    const total = measuredSec || durationSec;
    const srt = generateSrtFromBeats([{ narrationText: shortData.fullNarration, measuredDuration: total }]);
    triggerTextDownload(`short_${Date.now()}.srt`, srt, 'text/plain');
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleGenerateShort}
        className="rounded-2xl border border-cinema-border bg-cinema-panel p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <Zap className="h-5 w-5 text-cinema-accent" />
              Shorts & Reels Studio (9:16 Vertical • 15s–90s)
            </h2>
            <p className="text-xs text-zinc-400">
              1-click viral Short generator with Video Language selector, vertical 9:16 prompts, Free Edge TTS voiceover & .SRT subtitles.
            </p>
          </div>
          <span className="rounded-full bg-cinema-cyan/15 px-3 py-1 text-xs font-semibold text-cinema-cyan">
            Aspect Ratio: 9:16 Vertical
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs text-zinc-400">Video Language (ভিডিওর ভাষা)</label>
            <select
              value={videoLanguage}
              onChange={(e) => setVideoLanguage(e.target.value)}
              className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Short Duration</label>
            <select
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
            >
              {SHORT_DURATIONS.map((d) => (
                <option key={d.sec} value={d.sec}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Genre</label>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
            >
              {Object.keys(GENRE_RULEBOOKS).map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-zinc-400">Camera Style</label>
            <select
              value={cameraStyle}
              onChange={(e) => setCameraStyle(e.target.value)}
              className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
            >
              {CAMERA_MOVEMENTS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-3 md:flex-row">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter your Short video topic (e.g., রহস্যময় কৈলাস পর্বতের অজানা কথা / AI Sci-Fi Twist)..."
            className="flex-1 rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2.5 text-sm text-white focus:border-cinema-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg bg-cinema-accent px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Generating Short...' : 'Generate Short Video Plan'}
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>
        )}
      </form>

      {shortData && (
        <div className="space-y-4">
          {/* Narration, Voiceover & SEO Summary */}
          <div className="rounded-2xl border border-cinema-border bg-cinema-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">{shortData.title}</h3>
                <p className="text-xs text-amber-300">Hook: {shortData.hookLine}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleGenerateShortVoice}
                  disabled={ttsLoading}
                  className="flex items-center gap-1.5 rounded-lg bg-cinema-cyan px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300 disabled:opacity-50"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {ttsLoading ? 'Generating Voice...' : 'Generate Free Voice (Edge TTS)'}
                </button>
                <button
                  onClick={handleDownloadSrt}
                  className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-3 py-1.5 text-xs text-zinc-200 hover:border-cinema-accent"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download .SRT
                </button>
                {onSaveToFullStudio && (
                  <button
                    onClick={() =>
                      onSaveToFullStudio({
                        title: shortData.title,
                        seedTopic: topic,
                        genre,
                        videoLanguage,
                        durationMinutes: 5,
                        aspectRatio: '9:16',
                        stage1: {
                          title: shortData.title,
                          logline: shortData.fullNarration,
                          openingHook: shortData.hookLine,
                          centralConflict: topic,
                          emotionalCore: genre,
                          cinematicDirection: cameraStyle
                        },
                        scenes: (shortData.scenes || []).map((s) => ({
                          ...s,
                          partNumber: 1,
                          beatId: 'SHORT_01',
                          cameraMovement: cameraStyle,
                          bengaliExplanation: s.creativeNote
                        }))
                      })
                    }
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300"
                  >
                    <Film className="h-3.5 w-3.5" />
                    Save to Full Studio
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-cinema-border bg-cinema-bg p-3 text-sm text-zinc-200">
              {shortData.fullNarration}
            </div>

            {audioUrl && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-cinema-border bg-cinema-bg p-3">
                <audio controls src={audioUrl} className="h-9 flex-1" />
                {measuredSec && (
                  <span className="text-xs font-semibold text-cinema-cyan">
                    Measured Duration: {measuredSec}s
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 text-xs text-zinc-300 md:grid-cols-2">
              <div className="rounded-lg bg-cinema-bg p-2.5">
                <span className="text-zinc-500">YouTube Title: </span>
                <span className="font-semibold text-white">{shortData.youtubeTitle}</span>
              </div>
              <div className="rounded-lg bg-cinema-bg p-2.5">
                <span className="text-zinc-500">Tags: </span>
                <span>{(shortData.tags || []).join(', ')}</span>
              </div>
            </div>
          </div>

          {/* Vertical Scene Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(shortData.scenes || []).map((sc) => (
              <div key={sc.sceneNumber} className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-cinema-accent/20 px-2 py-0.5 text-xs font-bold text-cinema-accent">
                    Shot #{sc.sceneNumber} ({sc.durationSeconds || 7.5}s)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setScenePreviews((prev) => ({
                        ...prev,
                        [sc.sceneNumber]: buildPollinationsImageUrl(sc.imagePrompt, { width: 720, height: 1280 })
                      }))
                    }
                    className="flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
                  >
                    <ImageIcon className="h-3 w-3 text-cinema-cyan" />
                    Free Preview
                  </button>
                </div>

                {scenePreviews[sc.sceneNumber] && (
                  <img
                    src={scenePreviews[sc.sceneNumber]}
                    alt={`Shot ${sc.sceneNumber}`}
                    className="h-56 w-full rounded-lg border border-cinema-border object-cover"
                  />
                )}

                <p className="text-xs text-zinc-300">{sc.creativeNote}</p>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>9:16 Image Prompt</span>
                    <button
                      onClick={() => copyText(`s-img-${sc.sceneNumber}`, sc.imagePrompt)}
                      className="flex items-center gap-1 text-zinc-300 hover:text-white"
                    >
                      {copiedKey === `s-img-${sc.sceneNumber}` ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  </div>
                  <div className="rounded bg-cinema-bg p-2 text-[11px] text-zinc-300">{sc.imagePrompt}</div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>9:16 9-Point I2V Prompt</span>
                    <button
                      onClick={() => copyText(`s-i2v-${sc.sceneNumber}`, sc.i2vPrompt)}
                      className="flex items-center gap-1 text-zinc-300 hover:text-white"
                    >
                      {copiedKey === `s-i2v-${sc.sceneNumber}` ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  </div>
                  <div className="rounded bg-cinema-bg p-2 text-[11px] text-zinc-300">{sc.i2vPrompt}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
