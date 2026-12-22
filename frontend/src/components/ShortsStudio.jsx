import React, { useEffect, useState } from 'react';
import {
  Zap,
  Sparkles,
  Copy,
  Check,
  Volume2,
  Download,
  Upload,
  Rocket,
  Lock,
  AlertTriangle,
  Image as ImageIcon
} from 'lucide-react';
import { resolveVideoLanguageInfo, loadSettings } from '../db/settingsStore';
import { GENRE_RULEBOOKS, CAMERA_MOVEMENTS, MYTHOLOGY_VISUAL_STYLES } from '../presets/cinemaPresets';
import { callGeminiJson, validateScenePromptQC } from '../services/geminiService';
import {
  generateBeatTtsAudio,
  measureAudioBlobDuration,
  generateShortsPhraseSrt
} from '../services/audioService';
import { generateFreeImageBlob } from '../services/freeMediaService';
import { bridgePost, triggerTextDownload } from '../services/bridgeClient';
import { blobToDataUrl } from '../db/cinemaDb';
import VideoLanguageSelector from './VideoLanguageSelector';

const SHORT_DURATIONS = [
  { sec: 30, label: '30s (~5–6 clips)' },
  { sec: 45, label: '45s (~7–8 clips)' },
  { sec: 60, label: '60s (~9–11 clips)' },
  { sec: 90, label: '90s (~13–15 clips)' },
  { sec: 120, label: '120s (2m Extended Short)' },
  { sec: 180, label: '180s (3m Extended Short)' }
];

export default function ShortsStudio({ initialSeed, onSaveToFullStudio }) {
  const [step, setStep] = useState(1);
  const [topic, setTopic] = useState('');
  const [genre, setGenre] = useState('Hindu Mythology');
  const [videoLanguage, setVideoLanguage] = useState(() => loadSettings().UI_LANGUAGE || 'bn');
  const [voiceGender, setVoiceGender] = useState('Male');
  const [customLanguage, setCustomLanguage] = useState('');
  const [durationSec, setDurationSec] = useState(45);
  const [cameraStyle, setCameraStyle] = useState('FPV Drone Dive');
  const [visualStyle, setVisualStyle] = useState('3D Stylized Epic');
  const [colorGrade, setColorGrade] = useState('golden_myth');
  const [ttsSpeed, setTtsSpeed] = useState(1.15);
  const [videoEngineMode, setVideoEngineMode] = useState('flow_only');
  const [wanColabUrl, setWanColabUrl] = useState(() => localStorage.getItem('wan_colab_url') || '');

  const [scriptData, setScriptData] = useState(null);
  const [charRefDataUrls, setCharRefDataUrls] = useState({});
  const [audioDataUrl, setAudioDataUrl] = useState('');
  const [audioObjectUrl, setAudioObjectUrl] = useState('');
  const [measuredSec, setMeasuredSec] = useState(null);
  const [scenes, setScenes] = useState([]);
  const [seoKit, setSeoKit] = useState(null);
  const [srtText, setSrtText] = useState('');

  const [loadingMsg, setLoadingMsg] = useState('');
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [autopilotMsg, setAutopilotMsg] = useState('');

  useEffect(() => {
    if (initialSeed?.seedTopic) {
      setTopic(initialSeed.seedTopic);
      if (initialSeed.genre && GENRE_RULEBOOKS[initialSeed.genre]) {
        setGenre(initialSeed.genre);
      }
      setStep(1);
    }
  }, [initialSeed]);

  const copyText = async (key, text) => {
    await navigator.clipboard.writeText(text || '');
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1500);
  };

  const langInfo = resolveVideoLanguageInfo(videoLanguage, voiceGender, customLanguage);
  const rulebook = GENRE_RULEBOOKS[genre] || GENRE_RULEBOOKS['Hindu Mythology'];

  // STEP 2: Generate Viral Hook, Script & 1-2 Locked Characters
  const handleGenerateScriptAndChars = async () => {
    if (!topic.trim()) {
      setError('Enter a Short video topic or viral hook first.');
      return;
    }
    setError('');
    setLoadingMsg('Generating Viral Hook, Script & Character Lock...');
    try {
      const prompt = `Create Step 2 (Viral Shorts Script + 1-2 Locked Visual Anchors) for a ${durationSec}-second VERTICAL (9:16) Short.
Topic: "${topic}"
Genre: ${genre}
Video Output Language: ${langInfo.geminiName}
Genre Rulebook: ${rulebook.lightingPromptRule} ${rulebook.framingPromptRule}

RULES:
1. Write "title", "hook0to3s" (intense 0:00–0:03 scroll-stopping hook), "escalationBeats", "climaxTwist", "loopingCta", and "fullNarration" strictly in ${langInfo.geminiName}.
2. Keep "fullNarration" punchy and timed for ~${durationSec} seconds at ${ttsSpeed}x pace.
3. Write 1-2 "characters" with exact English "facialStructure", 2-line "fixedCostumeBlock" (costume + primary weapon silhouette), "exactOutfit", and a 16:9 5-View Turnaround (Front, Back, Left, Right, Close-Up) "referenceImagePrompt" in "${visualStyle}" style.
4. Policy-safe action ONLY (no blood/gore/kill — use sparks, shockwaves, debris), Diegetic SFX-Only in video prompts, and natural eye-line.

Return strict JSON:
{
  "title": "string",
  "hook0to3s": "0-3s scroll-stopping hook",
  "escalationBeats": ["string"],
  "climaxTwist": "string",
  "loopingCta": "string",
  "fullNarration": "Complete spoken narration",
  "characters": [
    {
      "id": "SHORT_CHAR_01",
      "name": "string",
      "facialStructure": "Exact English face, eyes, hair lock",
      "fixedCostumeBlock": "2-line immutable English costume & weapon silhouette",
      "exactOutfit": "Exact English attire & props lock",
      "referenceImagePrompt": "16:9 5-View Turnaround (Front, Back, Left, Right, Close-Up) English character sheet prompt"
    }
  ]
}`;
      const res = await callGeminiJson({ prompt });
      setScriptData(res);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMsg('');
    }
  };

  const handleGenFreeCharRef = async (ch) => {
    setError('');
    setLoadingMsg(`Generating free reference image for ${ch.name}...`);
    try {
      const blob = await generateFreeImageBlob(ch.referenceImagePrompt, { width: 720, height: 1280 });
      const dataUrl = await blobToDataUrl(blob);
      setCharRefDataUrls((prev) => ({ ...prev, [ch.id]: dataUrl }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMsg('');
    }
  };

  const handleUploadCharRef = async (chId, file) => {
    if (!file) return;
    const dataUrl = await blobToDataUrl(file);
    setCharRefDataUrls((prev) => ({ ...prev, [chId]: dataUrl }));
  };

  const handleGenerateShortsTts = async () => {
    if (!scriptData?.fullNarration) return;
    setError('');
    setLoadingMsg(`Generating Free Edge TTS (${langInfo.voice} @ ${ttsSpeed}x)...`);
    try {
      const blob = await generateBeatTtsAudio(scriptData.fullNarration, ttsSpeed, 'edge', langInfo.voice, {
        videoLanguage,
        voiceGender,
        customLanguage
      });
      const dur = await measureAudioBlobDuration(blob);
      const dataUrl = await blobToDataUrl(blob);
      setMeasuredSec(dur);
      setAudioDataUrl(dataUrl);
      setAudioObjectUrl(URL.createObjectURL(blob));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMsg('');
    }
  };

  const handleUploadAudio = async (file) => {
    if (!file) return;
    const dur = await measureAudioBlobDuration(file);
    const dataUrl = await blobToDataUrl(file);
    setMeasuredSec(dur);
    setAudioDataUrl(dataUrl);
    setAudioObjectUrl(URL.createObjectURL(file));
  };

  // STEP 3: Generate Vertical 9:16 Scenes in Safe Small Batches (2-3 scenes per call)
  const handleGenerateVerticalScenes = async () => {
    if (!scriptData) return;
    setError('');
    const targetDur = measuredSec || durationSec;
    const targetClipSec = 5.5; // Snappy 4.5-6.5s vertical clips
    const totalClips = Math.max(3, Math.ceil(targetDur / targetClipSec));
    const BATCH_SIZE = 3;

    const charAnchors = (scriptData.characters || [])
      .map((c) => `[${c.id} ${c.name}: Face=${c.facialStructure}; Outfit=${c.exactOutfit}]`)
      .join(' ');

    const builtScenes = [];
    let prevExit = 'Opening 9:16 vertical hook frame.';

    try {
      for (let i = 0; i < totalClips; i += BATCH_SIZE) {
        const count = Math.min(BATCH_SIZE, totalClips - i);
        const batchNum = Math.floor(i / BATCH_SIZE) + 1;
        const totalBatches = Math.ceil(totalClips / BATCH_SIZE);
        setLoadingMsg(`Generating Vertical 9:16 Scenes Batch ${batchNum}/${totalBatches}...`);

        const prompt = `Generate ${count} snappy VERTICAL (9:16) Shorts scenes (Scenes ${i + 1} to ${i + count} of ${totalClips}).
Title: ${scriptData.title}
Genre: ${genre}
Full Narration Context: "${scriptData.fullNarration}"
Locked Character Anchors: ${charAnchors}
Camera Style: ${cameraStyle}
Genre Lighting: ${rulebook.lightingPromptRule}
Previous Exit State: ${prevExit}

STRICT VERTICAL 9:16 & 9-POINT I2V RULES:
1. Every "imagePrompt" and "i2vPrompt" MUST be in crisp English and explicitly include: "vertical 9:16 framing, subject centered in upper-middle safe zone leaving bottom 25% clear for captions".
2. NEVER put spoken narrator words inside "imagePrompt" or "i2vPrompt".
3. Each "i2vPrompt" must specify 1 single clear primary action, camera motion, lighting, and ending frame.
4. Write "creativeNote" in ${langInfo.geminiName}.

Return strict JSON:
{
  "scenes": [
    {
      "sceneNumber": ${i + 1},
      "durationSeconds": 5.5,
      "activeCharacters": ["SHORT_CHAR_01"],
      "creativeNote": "string",
      "imagePrompt": "Vertical 9:16 English T2I prompt",
      "i2vPrompt": "Vertical 9:16 English 9-Point I2V prompt",
      "plannedExitState": "Exact last-frame visual state"
    }
  ]
}`;
        const res = await callGeminiJson({ prompt });
        const batch = Array.isArray(res?.scenes) ? res.scenes : [];
        batch.forEach((sc, idx) => {
          builtScenes.push({ ...sc, sceneNumber: i + idx + 1, partNumber: 1, beatId: 'SHORT_BEAT_01' });
        });
        if (builtScenes.length > 0) {
          prevExit = builtScenes[builtScenes.length - 1].plannedExitState || prevExit;
        }
      }
      setScenes(builtScenes);

      // Step 4: Generate Punchy Word/Phrase SRT & Shorts SEO Kit
      setLoadingMsg('Generating Shorts Phrase Captions (.srt) & SEO Kit...');
      const phraseSrt = generateShortsPhraseSrt(
        [{ narrationText: scriptData.fullNarration, measuredDuration: targetDur }],
        3
      );
      setSrtText(phraseSrt);

      const seoPrompt = `Create YouTube Shorts SEO Kit in ${langInfo.geminiName} for:
Title: ${scriptData.title}
Narration: ${scriptData.fullNarration}
Return strict JSON:
{
  "youtubeTitle": "Punchy title with #shorts (<=90 chars)",
  "youtubeDescription": "Short engaging description with hashtags",
  "hashtags": ["#shorts", "#tag2", "#tag3"],
  "coverFramePrompt": "Vertical 9:16 English cover image prompt"
}`;
      const seoRes = await callGeminiJson({ prompt: seoPrompt });
      setSeoKit(seoRes);
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMsg('');
    }
  };

  // STEP 4: 1-Click Run Shorts Autopilot via Bridge
  const handleRunShortsAutopilot = async () => {
    setError('');
    setAutopilotMsg('Starting Shorts Autopilot on Bridge...');
    try {
      const projectId = `shorts_${Date.now()}`;
      const audioFiles = audioDataUrl ? { SHORT_BEAT_01: audioDataUrl } : {};
      const res = await bridgePost('/api/autopilot/movie-run', {
        projectId,
        title: seoKit?.youtubeTitle || scriptData?.title || 'AI Short',
        aspectRatio: '9:16',
        format: 'shorts',
        videoLanguage,
        videoEngineMode,
        wanColabUrl,
        burnSubtitles: true,
        colorGrade,
        srtContent: srtText,
        scenes,
        refImages: charRefDataUrls,
        audioFiles
      });
      setAutopilotMsg(`Shorts Autopilot started! Job ID: ${res.jobId || 'running'}`);
    } catch (err) {
      setError(`Bridge offline or error: ${err.message}`);
      setAutopilotMsg('');
    }
  };

  const handleDownloadOfflineShortsPack = () => {
    const id = `shorts_${Date.now()}`;
    triggerTextDownload(
      `${id}_flow_manifest.json`,
      JSON.stringify({ aspectRatio: '9:16', format: 'shorts', videoLanguage, scenes }, null, 2),
      'application/json'
    );
    if (srtText) triggerTextDownload(`${id}_captions.srt`, srtText, 'text/plain');
    const bat = `@echo off
(
${scenes.map((s) => `echo file 'scene_${String(s.sceneNumber).padStart(3, '0')}.mp4'`).join('\n')}
) > concat_shorts.txt
ffmpeg -y -f concat -safe 0 -i concat_shorts.txt -i narration.mp3 -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,subtitles='${id}_captions.srt':force_style='Alignment=2,MarginV=120,Bold=1,Outline=2,FontName=Nirmala UI'" -c:v libx264 -c:a aac -shortest "${id}_final_9x16.mp4"
`;
    triggerTextDownload(`${id}_render_shorts.bat`, bat, 'text/plain');
  };

  return (
    <div className="space-y-5">
      {/* Stepper Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cinema-border bg-cinema-panel p-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Zap className="h-5 w-5 text-cinema-accent" />
            Shorts Studio — Fast 4-Step Viral 9:16 Pipeline
          </h2>
          <p className="text-xs text-zinc-400">
            1080×1920 Vertical • Upper-Middle Safe Zone • Snappy 4.5–6.5s Clips • Bold Centered Captions
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { n: 1, label: '1. Quick Setup' },
            { n: 2, label: '2. Hook & Audio-First' },
            { n: 3, label: '3. 9:16 Scenes & QC' },
            { n: 4, label: '4. Render & SEO' }
          ].map((s) => (
            <button
              key={s.n}
              onClick={() => setStep(s.n)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                step === s.n ? 'bg-cinema-accent text-black font-semibold' : 'bg-cinema-card text-zinc-300'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {loadingMsg && (
        <div className="rounded-xl border border-cinema-cyan/30 bg-cinema-cyan/10 p-3 text-xs font-medium text-cinema-cyan">
          {loadingMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>
      )}

      {/* STEP 1: Quick Shorts Setup */}
      {step === 1 && (
        <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Topic / Viral Idea</label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. রহস্যময় কৈলাস পর্বতের অজানা সত্য / Europa Deep Space Signal"
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <VideoLanguageSelector
              videoLanguage={videoLanguage}
              voiceGender={voiceGender}
              customLanguage={customLanguage}
              onChange={(v) => {
                setVideoLanguage(v.videoLanguage);
                setVoiceGender(v.voiceGender);
                setCustomLanguage(v.customLanguage);
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Duration Preset</label>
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
              <label className="mb-1 block text-xs text-zinc-400">Genre / Visual Rulebook</label>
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
              <label className="mb-1 block text-xs text-zinc-400">Higgsfield Camera Rig</label>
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
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Visual Style</label>
              <select
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              >
                {MYTHOLOGY_VISUAL_STYLES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Color Grade</label>
              <select
                value={colorGrade}
                onChange={(e) => setColorGrade(e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              >
                <option value="golden_myth">Golden Myth</option>
                <option value="teal_amber">Teal & Amber (Sci-Fi)</option>
                <option value="ghibli_warm">Ghibli Warm</option>
                <option value="noir">Noir Suspense</option>
                <option value="none">Natural</option>
              </select>
            </div>
          </div>

          <button
            onClick={handleGenerateScriptAndChars}
            disabled={Boolean(loadingMsg)}
            className="flex items-center gap-2 rounded-lg bg-cinema-accent px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Step 2: Generate Viral Hook, Script & Character Lock
          </button>
        </div>
      )}

      {/* STEP 2: Viral Hook, Character Lock & Audio-First TTS */}
      {step === 2 && scriptData && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5 space-y-3">
            <h3 className="text-base font-bold text-white">{scriptData.title}</h3>
            <div className="grid grid-cols-1 gap-2 text-xs md:grid-cols-3">
              <div className="rounded-lg bg-cinema-bg p-3">
                <span className="font-semibold text-amber-400">0–3s Hook: </span>
                <span className="text-zinc-200">{scriptData.hook0to3s}</span>
              </div>
              <div className="rounded-lg bg-cinema-bg p-3">
                <span className="font-semibold text-cinema-cyan">Climax/Twist: </span>
                <span className="text-zinc-200">{scriptData.climaxTwist}</span>
              </div>
              <div className="rounded-lg bg-cinema-bg p-3">
                <span className="font-semibold text-emerald-400">Loopable CTA: </span>
                <span className="text-zinc-200">{scriptData.loopingCta}</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">
                Audio-First Voiceover Script ({langInfo.label} • {langInfo.voice})
              </label>
              <textarea
                rows={3}
                value={scriptData.fullNarration}
                onChange={(e) => setScriptData({ ...scriptData, fullNarration: e.target.value })}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-3 text-sm text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-300">
                <span>Shorts Speed: {ttsSpeed}x</span>
                <input
                  type="range"
                  min="1.0"
                  max="1.3"
                  step="0.01"
                  value={ttsSpeed}
                  onChange={(e) => setTtsSpeed(Number(e.target.value))}
                  className="w-24 accent-cyan-400"
                />
              </div>
              <button
                onClick={handleGenerateShortsTts}
                disabled={Boolean(loadingMsg)}
                className="flex items-center gap-1.5 rounded-lg bg-cinema-cyan px-3.5 py-2 text-xs font-semibold text-black"
              >
                <Volume2 className="h-4 w-4" />
                Generate Free Edge TTS
              </button>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-zinc-200">
                <Upload className="h-3.5 w-3.5" />
                Upload Audio
                <input type="file" accept="audio/*" className="hidden" onChange={(e) => handleUploadAudio(e.target.files?.[0])} />
              </label>
              {measuredSec && (
                <span className="rounded bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-300">
                  Measured: {measuredSec}s (~{Math.max(3, Math.ceil(measuredSec / 5.5))} clips)
                </span>
              )}
            </div>

            {audioObjectUrl && <audio controls src={audioObjectUrl} className="h-9 w-full" />}
          </div>

          {/* 1-2 Locked Character Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(scriptData.characters || []).map((ch) => (
              <div key={ch.id} className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                    <Lock className="h-3.5 w-3.5 text-emerald-400" />
                    {ch.name} ({ch.id})
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => handleGenFreeCharRef(ch)}
                      className="flex items-center gap-1 rounded bg-cinema-accent/20 px-2.5 py-1 text-[11px] text-amber-200"
                    >
                      <ImageIcon className="h-3 w-3" /> Free AI Ref
                    </button>
                    <label className="cursor-pointer rounded border border-cinema-border px-2.5 py-1 text-[11px] text-zinc-300">
                      Upload
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadCharRef(ch.id, e.target.files?.[0])} />
                    </label>
                  </div>
                </div>
                {charRefDataUrls[ch.id] && (
                  <img src={charRefDataUrls[ch.id]} alt={ch.name} className="h-44 w-full rounded-lg object-cover" />
                )}
                <p className="text-[11px] text-zinc-400">Face Lock: {ch.facialStructure}</p>
                <p className="text-[11px] text-zinc-400">Outfit Lock: {ch.exactOutfit}</p>
              </div>
            ))}
          </div>

          <button
            onClick={handleGenerateVerticalScenes}
            disabled={Boolean(loadingMsg)}
            className="flex items-center gap-2 rounded-lg bg-cinema-accent px-5 py-2.5 text-sm font-semibold text-black hover:bg-amber-400"
          >
            <Sparkles className="h-4 w-4" />
            Step 3: Generate Vertical 9:16 Scenes & Captions
          </button>
        </div>
      )}

      {/* STEP 3: Vertical 9:16 Scene Cards + QC */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              Vertical 9:16 Scenes ({scenes.length} clips • Safe Caption Zone)
            </h3>
            <button
              onClick={() => setStep(4)}
              className="rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black"
            >
              Proceed to Step 4: Render & SEO
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {scenes.map((sc) => {
              const qc = validateScenePromptQC(sc, { stage3: { characters: scriptData?.characters || [] } });
              return (
                <div key={sc.sceneNumber} className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-cinema-accent/20 px-2 py-0.5 text-xs font-bold text-cinema-accent">
                      Shot #{sc.sceneNumber} ({sc.durationSeconds || 5.5}s)
                    </span>
                  </div>
                  {qc.length > 0 && (
                    <div className="rounded bg-amber-500/10 p-2 text-[11px] text-amber-300">
                      <AlertTriangle className="mr-1 inline h-3 w-3" />
                      {qc[0]}
                    </div>
                  )}
                  <p className="text-xs text-zinc-300">{sc.creativeNote}</p>
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>9:16 Image Prompt</span>
                      <button onClick={() => copyText(`img-${sc.sceneNumber}`, sc.imagePrompt)}>
                        {copiedKey === `img-${sc.sceneNumber}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                    <div className="rounded bg-cinema-bg p-2 text-[11px] text-zinc-300">{sc.imagePrompt}</div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-400">
                      <span>9:16 9-Point I2V Prompt</span>
                      <button onClick={() => copyText(`i2v-${sc.sceneNumber}`, sc.i2vPrompt)}>
                        {copiedKey === `i2v-${sc.sceneNumber}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                    <div className="rounded bg-cinema-bg p-2 text-[11px] text-zinc-300">{sc.i2vPrompt}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 4: 1-Click Render, Phrase SRT, SEO & Offline Fallback */}
      {step === 4 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-cinema-border bg-cinema-card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white">1-Click Shorts Autopilot & Offline Pack</h3>
            <p className="text-xs text-zinc-400">
              Renders 1080×1920 vertical MP4 with bold centered Shorts captions (<code>Nirmala UI</code> Indic Unicode) + {colorGrade} grade.
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <select
                value={videoEngineMode}
                onChange={(e) => setVideoEngineMode(e.target.value)}
                className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white"
              >
                <option value="auto_hybrid">Engine: Auto Hybrid (Flow + Wan 2.1)</option>
                <option value="wan_only">Engine: 100% Wan 2.1 Free (0 Video Cr)</option>
                <option value="flow_only">Engine: 100% Google Flow</option>
              </select>
              {videoEngineMode !== 'flow_only' && (
                <input
                  type="url"
                  value={wanColabUrl}
                  onChange={(e) => {
                    setWanColabUrl(e.target.value);
                    localStorage.setItem('wan_colab_url', e.target.value);
                  }}
                  placeholder="Wan 2.1 Colab URL (https://...trycloudflare.com)"
                  className="w-60 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white placeholder:text-zinc-500"
                />
              )}
              <button
                onClick={handleRunShortsAutopilot}
                className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black hover:bg-amber-400"
              >
                <Rocket className="h-4 w-4" />
                Run Shorts Autopilot (Bridge)
              </button>
              <button
                onClick={handleDownloadOfflineShortsPack}
                className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                Download Offline Shorts Pack
              </button>
              {onSaveToFullStudio && scriptData && (
                <button
                  onClick={() =>
                    onSaveToFullStudio({
                      title: scriptData.title,
                      seedTopic: topic,
                      genre,
                      videoLanguage,
                      voiceGender,
                      customLanguage,
                      durationMinutes: 5,
                      aspectRatio: '9:16',
                      scenes
                    })
                  }
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-300"
                >
                  Open in 9-Stage Studio
                </button>
              )}
            </div>
            {autopilotMsg && <div className="text-xs text-emerald-300">{autopilotMsg}</div>}

            {seoKit && (
              <div className="space-y-2 pt-2 text-xs">
                <div className="rounded bg-cinema-bg p-2.5 text-white font-semibold">{seoKit.youtubeTitle}</div>
                <div className="rounded bg-cinema-bg p-2.5 text-zinc-300">{seoKit.youtubeDescription}</div>
                <div className="rounded bg-cinema-bg p-2.5 text-cinema-cyan">{(seoKit.hashtags || []).join(' ')}</div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-cinema-border bg-cinema-card p-5 space-y-2">
            <h3 className="text-sm font-semibold text-white">Shorts Word/Phrase Captions (.srt)</h3>
            <textarea
              rows={12}
              value={srtText}
              onChange={(e) => setSrtText(e.target.value)}
              className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2.5 font-mono text-[11px] text-zinc-200"
            />
          </div>
        </div>
      )}
    </div>
  );
}
