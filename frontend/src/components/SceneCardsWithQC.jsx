import React, { useState } from 'react';
import { Copy, Check, AlertTriangle, Send, Wrench, Volume2, Camera } from 'lucide-react';
import { validateScenePromptQC } from '../services/geminiService';

export default function SceneCardsWithQC({
  project,
  scenes = [],
  onUpdateScene,
  onQueueToFlow,
  onReviseScene
}) {
  const [copiedKey, setCopiedKey] = useState('');
  const [revisingSceneNum, setRevisingSceneNum] = useState(null);
  const [issueText, setIssueText] = useState('');

  const copyText = async (key, text) => {
    await navigator.clipboard.writeText(text || '');
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1600);
  };

  return (
    <div className="space-y-4">
      {scenes.map((scene, idx) => {
        const qcWarnings = validateScenePromptQC(scene, project);
        return (
          <div key={scene.sceneNumber} className="rounded-2xl border border-cinema-border bg-cinema-panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-cinema-border pb-2.5">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-cinema-accent/20 px-2.5 py-1 text-xs font-bold text-cinema-accent">
                  Scene #{scene.sceneNumber}
                </span>
                <span className="text-xs text-zinc-400">
                  Part {scene.partNumber || 1} • Beat {scene.beatId} • {scene.durationSeconds || 7.5}s
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300">
                  <Camera className="h-3 w-3 text-cinema-cyan" />
                  {scene.cameraMovement}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setRevisingSceneNum(revisingSceneNum === scene.sceneNumber ? null : scene.sceneNumber)}
                  className="flex items-center gap-1 rounded-lg border border-cinema-border px-2.5 py-1 text-xs text-zinc-300 hover:border-amber-400 hover:text-amber-300"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Stage 9 Fix
                </button>
                <button
                  onClick={() => onQueueToFlow?.(scene)}
                  className="flex items-center gap-1.5 rounded-lg bg-cinema-cyan px-3 py-1 text-xs font-semibold text-black hover:bg-cyan-300"
                >
                  <Send className="h-3.5 w-3.5" />
                  Queue to Flow AI
                </button>
              </div>
            </div>

            {qcWarnings.length > 0 && (
              <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  Client-Side QC Warnings:
                </div>
                <ul className="list-inside list-disc space-y-0.5">
                  {qcWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {revisingSceneNum === scene.sceneNumber && (
              <div className="mb-3 flex flex-wrap gap-2 rounded-xl border border-amber-500/30 bg-cinema-bg p-3">
                <input
                  type="text"
                  value={issueText}
                  onChange={(e) => setIssueText(e.target.value)}
                  placeholder="Describe glitch (e.g., face drift, extra limb, morphing)..."
                  className="flex-1 rounded-lg border border-cinema-border bg-cinema-panel px-3 py-1.5 text-xs text-white focus:outline-none"
                />
                <button
                  onClick={() => {
                    onReviseScene?.(scene, issueText || 'Simplify action and strengthen facial lock');
                    setRevisingSceneNum(null);
                    setIssueText('');
                  }}
                  className="rounded-lg bg-cinema-accent px-3 py-1.5 text-xs font-semibold text-black"
                >
                  Regenerate Only This Scene
                </button>
              </div>
            )}

            {/* Clean 3-Card Scene UI */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              {/* Card 1: Creative Explanation */}
              <div className="rounded-xl border border-cinema-border bg-cinema-card p-3.5">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  1. Creative Direction
                </div>
                <p className="text-xs leading-relaxed text-zinc-200">{scene.bengaliExplanation}</p>
                <div className="mt-3 border-t border-cinema-border pt-2 text-[11px] text-zinc-400">
                  <div>
                    <span className="text-zinc-500">Exit State:</span> {scene.plannedExitState}
                  </div>
                </div>
              </div>

              {/* Card 2: English Image + I2V Prompt */}
              <div className="rounded-xl border border-cinema-border bg-cinema-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cinema-cyan">
                    2. English Image & 9-Point I2V
                  </span>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] text-zinc-400">Image (T2I)</span>
                    <button
                      onClick={() => copyText(`img-${scene.sceneNumber}`, scene.imagePrompt)}
                      className="flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                    >
                      {copiedKey === `img-${scene.sceneNumber}` ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={scene.imagePrompt || ''}
                    onChange={(e) => onUpdateScene(idx, { ...scene, imagePrompt: e.target.value })}
                    className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2 text-[11px] text-zinc-200 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-[11px] text-zinc-400">Video (9-Point I2V)</span>
                    <button
                      onClick={() => copyText(`i2v-${scene.sceneNumber}`, scene.i2vPrompt)}
                      className="flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white"
                    >
                      {copiedKey === `i2v-${scene.sceneNumber}` ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      Copy
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={scene.i2vPrompt || ''}
                    onChange={(e) => onUpdateScene(idx, { ...scene, i2vPrompt: e.target.value })}
                    className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2 text-[11px] text-zinc-200 focus:outline-none"
                  />
                </div>
              </div>

              {/* Card 3: Separate Audio/TTS, Duration & SFX */}
              <div className="rounded-xl border border-cinema-border bg-cinema-card p-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                  <Volume2 className="h-3.5 w-3.5" />
                  3. Separate Audio, Duration & SFX
                </div>
                <div className="space-y-2 text-xs text-zinc-300">
                  <div className="rounded-lg bg-cinema-bg p-2">
                    <span className="text-zinc-500">Linked Beat: </span>
                    <span className="font-mono text-emerald-300">{scene.beatId}</span>
                  </div>
                  <div className="rounded-lg bg-cinema-bg p-2">
                    <span className="text-zinc-500">Clip Duration: </span>
                    <span className="font-semibold text-white">{scene.durationSeconds || 7.5}s</span>
                  </div>
                  <div className="rounded-lg bg-cinema-bg p-2">
                    <span className="text-zinc-500">BGM Cue: </span>
                    <span>{scene.bgmCue || 'Atmospheric score'}</span>
                  </div>
                  <div className="rounded-lg bg-cinema-bg p-2">
                    <span className="text-zinc-500">SFX Cue: </span>
                    <span>{scene.sfxCue || 'Ambient foley'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
