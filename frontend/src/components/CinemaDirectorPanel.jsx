import React from 'react';
import { Camera, Aperture, Gauge, Sparkles } from 'lucide-react';
import {
  CAMERA_MOVEMENTS,
  LENS_FORMATS,
  GENRE_RULEBOOKS,
  getMotionIntensityLabel
} from '../presets/cinemaPresets';

export default function CinemaDirectorPanel({ genre, directorSettings, onChange }) {
  const rulebook = GENRE_RULEBOOKS[genre] || GENRE_RULEBOOKS['Hollywood Sci-Fi'];
  const current = {
    cameraMovement: directorSettings?.cameraMovement || rulebook.defaultCamera,
    lensFormat: directorSettings?.lensFormat || rulebook.defaultLens,
    motionIntensity: directorSettings?.motionIntensity ?? rulebook.defaultMotion
  };

  return (
    <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Camera className="h-5 w-5 text-cinema-cyan" />
          <h3 className="text-base font-semibold text-white">Higgsfield-Style Cinema Director Panel</h3>
        </div>
        <span className="rounded-full bg-cinema-cyan/15 px-3 py-0.5 text-xs font-medium text-cinema-cyan">
          Rulebook: {rulebook.label}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <Camera className="h-3.5 w-3.5 text-zinc-400" />
            Default Camera Movement
          </label>
          <select
            value={current.cameraMovement}
            onChange={(e) => onChange({ ...current, cameraMovement: e.target.value })}
            className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
          >
            {CAMERA_MOVEMENTS.map((cam) => (
              <option key={cam} value={cam}>
                {cam}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
            <Aperture className="h-3.5 w-3.5 text-zinc-400" />
            Lens & Format
          </label>
          <select
            value={current.lensFormat}
            onChange={(e) => onChange({ ...current, lensFormat: e.target.value })}
            className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
          >
            {LENS_FORMATS.map((lens) => (
              <option key={lens} value={lens}>
                {lens}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-300">
            <span className="flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-zinc-400" />
              Motion Intensity
            </span>
            <span className="text-cinema-accent">{getMotionIntensityLabel(current.motionIntensity)}</span>
          </label>
          <input
            type="range"
            min="1"
            max="10"
            value={current.motionIntensity}
            onChange={(e) => onChange({ ...current, motionIntensity: Number(e.target.value) })}
            className="mt-2 w-full accent-amber-500"
          />
          <div className="flex justify-between text-[10px] text-zinc-500">
            <span>Subtle (1–3)</span>
            <span>Cinematic (4–6)</span>
            <span>Dynamic (7–10)</span>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-cinema-border bg-cinema-bg/70 p-3 text-xs text-zinc-300">
        <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-300">
          <Sparkles className="h-3.5 w-3.5" />
          Auto-Injected Genre Lighting & Framing Rulebook
        </div>
        <p className="text-zinc-400">{rulebook.lightingPromptRule}</p>
        <p className="mt-1 text-zinc-400">{rulebook.framingPromptRule}</p>
      </div>
    </div>
  );
}
