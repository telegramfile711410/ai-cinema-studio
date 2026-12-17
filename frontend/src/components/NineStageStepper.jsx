import React, { useRef, useState } from 'react';
import { Lock, CheckCircle2, Play, Pause, Sparkles } from 'lucide-react';
import {
  computeMovieParts,
  generateBatchedScenes,
  generateStage1Concept,
  generateStage2Architecture,
  generateStage3Bible,
  generateStage4AudioBeats,
  generateStage8SeoAndPlan,
  reviseSingleScene
} from '../services/geminiService';
import { GENRE_RULEBOOKS, VIDEO_PLATFORMS } from '../presets/cinemaPresets';
import { SUPPORTED_LANGUAGES } from '../db/settingsStore';
import CinemaDirectorPanel from './CinemaDirectorPanel';
import BibleManager from './BibleManager';
import AudioFirstPlanner from './AudioFirstPlanner';
import SceneCardsWithQC from './SceneCardsWithQC';
import YouTubeSEOKit from './YouTubeSEOKit';
import { bridgePost } from '../services/bridgeClient';

const STAGES = [
  { num: 1, title: '1. Concept' },
  { num: 2, title: '2. Architecture' },
  { num: 3, title: '3. Bible Lock' },
  { num: 4, title: '4. Audio-First' },
  { num: 5, title: '5. Scene Plan' },
  { num: 6, title: '6. Image Prompts' },
  { num: 7, title: '7. 9-Pt I2V & QC' },
  { num: 8, title: '8. Subtitles & SEO' },
  { num: 9, title: '9. Revision' }
];

export default function NineStageStepper({ project, uiLang, onUpdateProject }) {
  const [activeStage, setActiveStage] = useState(project.currentStage || 1);
  const [activePart, setActivePart] = useState(1);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [retryMsg, setRetryMsg] = useState('');
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  const locks = project.locks || {};
  const parts = computeMovieParts(project.durationMinutes);
  const effectiveLang = project.videoLanguage || uiLang || 'bn';

  const isStageUnlocked = (num) => {
    if (num === 1) return true;
    return Boolean(locks[`stage${num - 1}`]);
  };

  const lockStage = (num) => {
    const next = {
      ...project,
      locks: { ...locks, [`stage${num}`]: !locks[`stage${num}`] },
      currentStage: Math.max(project.currentStage || 1, Math.min(9, num + 1))
    };
    onUpdateProject(next);
    if (!locks[`stage${num}`] && num < 9) {
      setActiveStage(num + 1);
    }
  };

  const pauseGeneration = () => {
    abortRef.current?.abort();
    setLoadingMsg('');
    setRetryMsg('Paused by user.');
  };

  const runStageGenerator = async (stageNum) => {
    setError('');
    setRetryMsg('');
    abortRef.current = new AbortController();
    const signal = abortRef.current.signal;

    try {
      if (stageNum === 1) {
        setLoadingMsg('Generating Stage 1 Concept...');
        const stage1 = await generateStage1Concept(project, effectiveLang, signal);
        onUpdateProject({ ...project, title: stage1.title || project.title, stage1 });
      } else if (stageNum === 2) {
        setLoadingMsg('Architecting Full Story & Acts...');
        const stage2 = await generateStage2Architecture(project, effectiveLang, signal);
        onUpdateProject({ ...project, stage2 });
      } else if (stageNum === 3) {
        setLoadingMsg('Building Character, Creature & World Bible...');
        const stage3 = await generateStage3Bible(project, effectiveLang, signal);
        onUpdateProject({ ...project, stage3 });
      } else if (stageNum === 4) {
        setLoadingMsg(`Generating Audio-First Beats for Part ${activePart}...`);
        const res = await generateStage4AudioBeats(project, activePart, effectiveLang, signal);
        const otherBeats = (project.audioBeats || []).filter((b) => b.partNumber !== activePart);
        const partBeats = (res.beats || []).map((b) => ({ ...b, partNumber: activePart }));
        onUpdateProject({ ...project, audioBeats: [...otherBeats, ...partBeats] });
      } else if (stageNum === 5 || stageNum === 6 || stageNum === 7) {
        const partBeats = (project.audioBeats || []).filter((b) => (b.partNumber || 1) === activePart);
        if (partBeats.length === 0) {
          throw new Error('Generate Stage 4 Audio Beats for this Part first.');
        }
        const existingPartScenes = (project.scenes || []).filter((s) => (s.partNumber || 1) === activePart);
        const otherPartScenes = (project.scenes || []).filter((s) => (s.partNumber || 1) !== activePart);

        const { scenes, continuityState } = await generateBatchedScenes({
          project,
          partNumber: activePart,
          beats: partBeats,
          uiLang: effectiveLang,
          signal,
          existingScenes: existingPartScenes,
          existingContinuity: project.continuityState,
          onBatchProgress: ({ batchNum, totalBatches, completedScenes, totalScenes }) => {
            setLoadingMsg(`Generating Batch ${batchNum}/${totalBatches} (${completedScenes}/${totalScenes} scenes)...`);
          },
          onRetry: ({ attempt, maxRetries, waitMs, status }) => {
            setRetryMsg(`HTTP ${status} rate limit — retrying (${attempt}/${maxRetries}) in ${Math.round(waitMs / 1000)}s...`);
          }
        });
        onUpdateProject({
          ...project,
          scenes: [...otherPartScenes, ...scenes],
          continuityState
        });
      } else if (stageNum === 8) {
        setLoadingMsg('Generating Subtitles & YouTube SEO Kit...');
        const stage8 = await generateStage8SeoAndPlan(project, effectiveLang, signal);
        onUpdateProject({ ...project, stage8 });
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        setError(err.message);
      }
    } finally {
      setLoadingMsg('');
    }
  };

  const handleQueueToFlow = async (scene) => {
    try {
      await bridgePost('/api/flow/queue-scene', {
        projectId: project.id,
        scene
      });
      setRetryMsg(`Scene #${scene.sceneNumber} queued to Flow AI bridge!`);
    } catch (err) {
      setError(`Bridge offline or error: ${err.message}`);
    }
  };

  const handleReviseScene = async (scene, issueDescription) => {
    setError('');
    setLoadingMsg(`Revising Scene #${scene.sceneNumber}...`);
    try {
      const revised = await reviseSingleScene({ project, scene, issueDescription, uiLang: effectiveLang });
      const updatedScenes = (project.scenes || []).map((s) =>
        s.sceneNumber === scene.sceneNumber ? { ...s, ...revised } : s
      );
      onUpdateProject({ ...project, scenes: updatedScenes });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingMsg('');
    }
  };

  const partScenes = (project.scenes || []).filter((s) => (s.partNumber || 1) === activePart);
  const partBeats = (project.audioBeats || []).filter((b) => (b.partNumber || 1) === activePart);

  return (
    <div className="space-y-5">
      {/* 9-Stage Gate Stepper */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-cinema-border bg-cinema-panel p-3">
        {STAGES.map((st) => {
          const unlocked = isStageUnlocked(st.num);
          const locked = Boolean(locks[`stage${st.num}`]);
          const active = activeStage === st.num;
          return (
            <button
              key={st.num}
              disabled={!unlocked}
              onClick={() => setActiveStage(st.num)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                active
                  ? 'bg-cinema-accent text-black font-semibold'
                  : locked
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : unlocked
                  ? 'bg-cinema-card text-zinc-200 hover:bg-zinc-800'
                  : 'cursor-not-allowed bg-cinema-bg text-zinc-600'
              }`}
            >
              {locked ? <CheckCircle2 className="h-3.5 w-3.5" /> : !unlocked ? <Lock className="h-3.5 w-3.5" /> : null}
              {st.title}
            </button>
          );
        })}
      </div>

      {/* Multi-Part Selector for 5-120 min movies */}
      {parts.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-cinema-border bg-cinema-panel px-4 py-2.5 text-xs">
          <span className="font-semibold text-zinc-400">Movie Parts ({project.durationMinutes} min):</span>
          {parts.map((p) => (
            <button
              key={p.partNumber}
              onClick={() => setActivePart(p.partNumber)}
              className={`rounded-md px-2.5 py-1 font-medium ${
                activePart === p.partNumber ? 'bg-cinema-cyan text-black' : 'bg-cinema-bg text-zinc-300'
              }`}
            >
              Part {p.partNumber} (~{p.targetMinutes}m)
            </button>
          ))}
        </div>
      )}

      {/* Status / Retry / Pause Bar */}
      {(loadingMsg || retryMsg || error) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cinema-border bg-cinema-panel px-4 py-3 text-xs">
          <div className="space-y-0.5">
            {loadingMsg && <div className="font-medium text-cinema-cyan">{loadingMsg}</div>}
            {retryMsg && <div className="text-amber-300">{retryMsg}</div>}
            {error && <div className="text-red-400">{error}</div>}
          </div>
          {loadingMsg && (
            <button
              onClick={pauseGeneration}
              className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </button>
          )}
        </div>
      )}

      {/* Stage Content */}
      <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5 space-y-5">
        {activeStage === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Video Language (ভিডিওর ভাষা)</label>
                <select
                  value={effectiveLang}
                  onChange={(e) => onUpdateProject({ ...project, videoLanguage: e.target.value })}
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
                <label className="mb-1 block text-xs text-zinc-400">Genre</label>
                <select
                  value={project.genre}
                  onChange={(e) => onUpdateProject({ ...project, genre: e.target.value })}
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
                <label className="mb-1 block text-xs text-zinc-400">Duration: {project.durationMinutes} min</label>
                <input
                  type="range"
                  min="5"
                  max="120"
                  value={project.durationMinutes}
                  onChange={(e) => onUpdateProject({ ...project, durationMinutes: Number(e.target.value) })}
                  className="mt-2 w-full accent-amber-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Aspect Ratio</label>
                <select
                  value={project.aspectRatio}
                  onChange={(e) => onUpdateProject({ ...project, aspectRatio: e.target.value })}
                  className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
                >
                  <option value="16:9">16:9 YouTube Cinema</option>
                  <option value="9:16">9:16 Shorts & Reels</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Target Video Platform</label>
                <select
                  value={project.targetPlatform}
                  onChange={(e) => onUpdateProject({ ...project, targetPlatform: e.target.value })}
                  className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
                >
                  {VIDEO_PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-zinc-400">Story Seed / Concept Prompt</label>
              <textarea
                rows={3}
                value={project.seedTopic || ''}
                onChange={(e) => onUpdateProject({ ...project, seedTopic: e.target.value })}
                placeholder="Enter your movie idea, historical mystery, or imported YouTube outlier..."
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-3 text-sm text-white"
              />
            </div>

            <CinemaDirectorPanel
              genre={project.genre}
              directorSettings={project.cinemaDefaults}
              onChange={(cinemaDefaults) => onUpdateProject({ ...project, cinemaDefaults })}
            />

            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => runStageGenerator(1)}
                disabled={Boolean(loadingMsg)}
                className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-300"
              >
                <Sparkles className="h-4 w-4" />
                Generate Stage 1 Concept
              </button>
              <button
                onClick={() => lockStage(1)}
                disabled={!project.stage1}
                className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black disabled:opacity-40"
              >
                <Lock className="h-4 w-4" />
                {locks.stage1 ? 'Unlock Stage 1' : 'Approve & Lock Stage 1'}
              </button>
            </div>

            {project.stage1 && (
              <div className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-2 text-xs">
                <div className="text-base font-semibold text-white">{project.stage1.title}</div>
                <p className="text-zinc-300"><strong>Logline:</strong> {project.stage1.logline}</p>
                <p className="text-zinc-300"><strong>Opening Hook:</strong> {project.stage1.openingHook}</p>
                <p className="text-zinc-300"><strong>Conflict:</strong> {project.stage1.centralConflict}</p>
                <p className="text-zinc-300"><strong>Emotional Core:</strong> {project.stage1.emotionalCore}</p>
              </div>
            )}
          </div>
        )}

        {activeStage === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => runStageGenerator(2)}
                disabled={Boolean(loadingMsg)}
                className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black"
              >
                <Sparkles className="h-4 w-4" />
                Generate Stage 2 Architecture
              </button>
              <button
                onClick={() => lockStage(2)}
                disabled={!project.stage2}
                className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black disabled:opacity-40"
              >
                <Lock className="h-4 w-4" />
                {locks.stage2 ? 'Unlock Stage 2' : 'Approve & Lock Stage 2'}
              </button>
            </div>
            {project.stage2 && (
              <div className="space-y-3 rounded-xl border border-cinema-border bg-cinema-card p-4 text-xs">
                <p className="text-zinc-200"><strong>Premise:</strong> {project.stage2.premise}</p>
                <p className="text-zinc-200"><strong>Climax:</strong> {project.stage2.climax}</p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(project.stage2.acts || []).map((act) => (
                    <div key={act.partNumber} className="rounded-lg border border-cinema-border bg-cinema-bg p-3">
                      <div className="font-semibold text-cinema-accent">Part {act.partNumber}: {act.title}</div>
                      <p className="mt-1 text-zinc-300">{act.summary}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeStage === 3 && (
          <div className="space-y-4">
            <button
              onClick={() => runStageGenerator(3)}
              disabled={Boolean(loadingMsg)}
              className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black"
            >
              <Sparkles className="h-4 w-4" />
              Generate Character, Creature & World Bible
            </button>
            <BibleManager
              project={project}
              isLocked={Boolean(locks.stage3)}
              onUpdateStage3={(stage3) => onUpdateProject({ ...project, stage3 })}
              onToggleLock={() => lockStage(3)}
            />
          </div>
        )}

        {activeStage === 4 && (
          <div className="space-y-4">
            <button
              onClick={() => runStageGenerator(4)}
              disabled={Boolean(loadingMsg)}
              className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black"
            >
              <Sparkles className="h-4 w-4" />
              Generate Audio-First Beats (Part {activePart})
            </button>
            <AudioFirstPlanner
              project={project}
              beats={partBeats}
              speedMultiplier={project.ttsSpeed || 1.12}
              onChangeSpeed={(ttsSpeed) => onUpdateProject({ ...project, ttsSpeed })}
              onUpdateBeats={(updatedPartBeats) => {
                const others = (project.audioBeats || []).filter((b) => (b.partNumber || 1) !== activePart);
                onUpdateProject({ ...project, audioBeats: [...others, ...updatedPartBeats] });
              }}
              isLocked={Boolean(locks.stage4)}
              onApproveAndLock={() => lockStage(4)}
            />
          </div>
        )}

        {(activeStage === 5 || activeStage === 6 || activeStage === 7 || activeStage === 9) && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => runStageGenerator(7)}
                  disabled={Boolean(loadingMsg)}
                  className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black"
                >
                  <Play className="h-4 w-4" />
                  Generate Batched Scenes, T2I & 9-Pt I2V (Part {activePart})
                </button>
                <button
                  onClick={() => lockStage(activeStage)}
                  disabled={partScenes.length === 0}
                  className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black disabled:opacity-40"
                >
                  <Lock className="h-4 w-4" />
                  Approve & Lock Stage {activeStage}
                </button>
              </div>
            </div>

            <SceneCardsWithQC
              project={project}
              scenes={partScenes}
              onUpdateScene={(idxInPart, updated) => {
                const others = (project.scenes || []).filter((s) => (s.partNumber || 1) !== activePart);
                const nextPart = partScenes.map((s, i) => (i === idxInPart ? updated : s));
                onUpdateProject({ ...project, scenes: [...others, ...nextPart] });
              }}
              onQueueToFlow={handleQueueToFlow}
              onReviseScene={handleReviseScene}
            />
          </div>
        )}

        {activeStage === 8 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => runStageGenerator(8)}
                disabled={Boolean(loadingMsg)}
                className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black"
              >
                <Sparkles className="h-4 w-4" />
                Generate YouTube SEO Kit & Editing Plan
              </button>
              <button
                onClick={() => lockStage(8)}
                className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black"
              >
                <Lock className="h-4 w-4" />
                Approve & Lock Stage 8
              </button>
            </div>
            <YouTubeSEOKit project={project} onUpdateProject={onUpdateProject} />
          </div>
        )}
      </div>
    </div>
  );
}
