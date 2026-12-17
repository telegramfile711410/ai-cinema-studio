import React from 'react';
import { Languages, Mic } from 'lucide-react';
import { VIDEO_LANGUAGES } from '../db/settingsStore';

export default function VideoLanguageSelector({
  videoLanguage = 'bn',
  voiceGender = 'Male',
  customLanguage = '',
  onChange,
  compact = false
}) {
  return (
    <div className={`flex flex-wrap items-end gap-2 ${compact ? '' : 'w-full'}`}>
      <div className="min-w-[160px] flex-1">
        <label className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-400">
          <Languages className="h-3.5 w-3.5 text-cinema-cyan" />
          Video Language
        </label>
        <select
          value={videoLanguage}
          onChange={(e) => onChange({ videoLanguage: e.target.value, voiceGender, customLanguage })}
          className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white focus:border-cinema-cyan focus:outline-none"
        >
          {VIDEO_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </div>

      <div className="min-w-[110px]">
        <label className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-400">
          <Mic className="h-3.5 w-3.5 text-cinema-accent" />
          Voice
        </label>
        <select
          value={voiceGender}
          onChange={(e) => onChange({ videoLanguage, voiceGender: e.target.value, customLanguage })}
          className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white focus:border-cinema-accent focus:outline-none"
        >
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
      </div>

      {videoLanguage === 'custom' && (
        <div className="min-w-[140px] flex-1">
          <label className="mb-1 block text-xs font-medium text-zinc-400">Custom Language Name</label>
          <input
            type="text"
            value={customLanguage}
            onChange={(e) => onChange({ videoLanguage, voiceGender, customLanguage: e.target.value })}
            placeholder="e.g. Korean, Arabic..."
            className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white focus:border-cinema-cyan focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
