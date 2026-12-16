import React, { useEffect, useState } from 'react';
import { Lock, Unlock, Upload, UserCheck, Globe, Bug, Sparkles } from 'lucide-react';
import { saveMediaBlob, getProjectMediaBlobs } from '../db/cinemaDb';
import { generateFreeImageBlob } from '../services/freeMediaService';

export default function BibleManager({ project, isLocked, onUpdateStage3, onToggleLock }) {
  const [previews, setPreviews] = useState({});
  const [generatingId, setGeneratingId] = useState('');
  const stage3 = project.stage3 || { characters: [], creatures: [], worlds: [] };

  useEffect(() => {
    let active = true;
    (async () => {
      const blobs = await getProjectMediaBlobs(project.id);
      const map = {};
      for (const b of blobs) {
        if (b.kind === 'reference_image' && b.blob) {
          map[b.refId] = URL.createObjectURL(b.blob);
        }
      }
      if (active) setPreviews(map);
    })();
    return () => {
      active = false;
    };
  }, [project.id]);

  const handleUploadRef = async (refId, file) => {
    if (!file) return;
    await saveMediaBlob({
      id: `${project.id}:reference_image:${refId}`,
      projectId: project.id,
      kind: 'reference_image',
      refId,
      blob: file,
      fileName: file.name
    });
    const url = URL.createObjectURL(file);
    setPreviews((prev) => ({ ...prev, [refId]: url }));
  };

  const handleGenerateFreeRef = async (item) => {
    if (!item.referenceImagePrompt) return;
    setGeneratingId(item.id);
    try {
      const blob = await generateFreeImageBlob(item.referenceImagePrompt, { width: 1024, height: 1024 });
      await saveMediaBlob({
        id: `${project.id}:reference_image:${item.id}`,
        projectId: project.id,
        kind: 'reference_image',
        refId: item.id,
        blob,
        fileName: `${item.id}_pollinations.png`
      });
      setPreviews((prev) => ({ ...prev, [item.id]: URL.createObjectURL(blob) }));
    } catch {
      // ignore transient network errors
    } finally {
      setGeneratingId('');
    }
  };

  const updateEntity = (section, idx, field, value) => {
    if (isLocked) return;
    const copy = structuredClone(stage3);
    copy[section][idx][field] = value;
    onUpdateStage3(copy);
  };

  const renderSection = (title, icon, sectionKey, items, fields) => (
    <div className="space-y-3">
      <h4 className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
        {icon}
        {title}
      </h4>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {(items || []).map((item, idx) => (
          <div key={item.id || idx} className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="rounded bg-cinema-accent/15 px-2 py-0.5 text-[11px] font-mono text-cinema-accent">
                  {item.id}
                </span>
                <input
                  type="text"
                  disabled={isLocked}
                  value={item.name || ''}
                  onChange={(e) => updateEntity(sectionKey, idx, 'name', e.target.value)}
                  className="mt-1 block w-full bg-transparent text-base font-semibold text-white focus:outline-none disabled:opacity-80"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleGenerateFreeRef(item)}
                  disabled={generatingId === item.id}
                  className="flex items-center gap-1 rounded-lg border border-cinema-accent/40 bg-cinema-accent/15 px-2.5 py-1.5 text-xs text-amber-200 hover:bg-cinema-accent/25 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {generatingId === item.id ? 'Generating...' : 'Free AI Ref'}
                </button>
                <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 text-xs text-zinc-300 hover:border-cinema-cyan">
                  <Upload className="h-3.5 w-3.5 text-cinema-cyan" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleUploadRef(item.id, e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {previews[item.id] && (
              <img
                src={previews[item.id]}
                alt={item.name}
                className="h-44 w-full rounded-lg border border-cinema-border object-cover"
              />
            )}

            {fields.map((f) => (
              <div key={f.key}>
                <label className="mb-0.5 block text-[11px] font-medium text-zinc-400">{f.label}</label>
                <textarea
                  rows={2}
                  disabled={isLocked}
                  value={item[f.key] || ''}
                  onChange={(e) => updateEntity(sectionKey, idx, f.key, e.target.value)}
                  className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 text-xs text-zinc-200 focus:border-cinema-accent focus:outline-none disabled:opacity-75"
                />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border bg-cinema-bg/60 p-4">
        <div>
          <h3 className="text-sm font-semibold text-white">Strict Face, Costume & World Identity Lock</h3>
          <p className="text-xs text-zinc-400">
            Locking Stage 3 injects these exact anchors into every downstream scene prompt and sends Reference Images to Flow AI.
          </p>
        </div>
        <button
          onClick={onToggleLock}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold ${
            isLocked
              ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'bg-cinema-accent text-black hover:bg-amber-400'
          }`}
        >
          {isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          {isLocked ? 'Bible Locked (Click to Unlock)' : 'Approve & Lock Stage 3 Bible'}
        </button>
      </div>

      {renderSection(
        'Character Bible',
        <UserCheck className="h-4 w-4 text-cinema-accent" />,
        'characters',
        stage3.characters,
        [
          { key: 'facialStructure', label: 'Facial Structure Lock (English)' },
          { key: 'exactOutfit', label: 'Exact Outfit & Accessories (English)' },
          { key: 'referenceImagePrompt', label: 'Reference Image T2I Prompt (English)' }
        ]
      )}

      {stage3.creatures?.length > 0 &&
        renderSection(
          'Creature Bible',
          <Bug className="h-4 w-4 text-purple-400" />,
          'creatures',
          stage3.creatures,
          [
            { key: 'anatomy', label: 'Anatomy & Scale (English)' },
            { key: 'referenceImagePrompt', label: 'Reference Image Prompt (English)' }
          ]
        )}

      {renderSection(
        'World & Environment Bible',
        <Globe className="h-4 w-4 text-cinema-cyan" />,
        'worlds',
        stage3.worlds,
        [
          { key: 'architectureAndProps', label: 'Architecture & Key Props (English)' },
          { key: 'referenceImagePrompt', label: 'Establishing World Prompt (English)' }
        ]
      )}
    </div>
  );
}
