import React, { useRef, useState } from 'react';
import { FileText, Download, Copy, Check, Youtube, Sparkles } from 'lucide-react';
import { generateSrtFromBeats } from '../services/audioService';
import { downloadSeoKit, downloadSrtSubtitles } from '../services/bridgeClient';
import { buildPollinationsImageUrl } from '../services/freeMediaService';

export default function YouTubeSEOKit({ project, onUpdateProject }) {
  const [copied, setCopied] = useState('');
  const [thumbUrl, setThumbUrl] = useState('');
  const [overlayText, setOverlayText] = useState(project.stage8?.titleOptions?.[0] || project.stage1?.title || '');
  const [composedUrl, setComposedUrl] = useState('');
  const canvasRef = useRef(null);

  const seo = project.stage8 || {};
  const srtPreview = project.srtContent || generateSrtFromBeats(project.audioBeats || []);

  const copy = async (key, val) => {
    await navigator.clipboard.writeText(val || '');
    setCopied(key);
    setTimeout(() => setCopied(''), 1500);
  };

  const handleComposeThumbnail = () => {
    if (!thumbUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.drawImage(img, 0, 0, 1280, 720);
      const grad = ctx.createLinearGradient(0, 380, 0, 720);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 380, 1280, 340);

      const text = (overlayText || 'EPIC AI CINEMA').slice(0, 55);
      ctx.font = 'bold 64px "Nirmala UI", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(text, 640, 640, 1180);
      ctx.fillStyle = '#FFD700';
      ctx.fillText(text, 640, 640, 1180);

      setComposedUrl(canvas.toDataURL('image/png'));
    };
    img.src = thumbUrl;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cinema-border bg-cinema-bg/70 p-4">
        <div className="flex items-center gap-2">
          <Youtube className="h-5 w-5 text-red-500" />
          <div>
            <h3 className="text-sm font-semibold text-white">Stage 8: Subtitles (.srt), YouTube SEO Kit & Viral Thumbnail Composer</h3>
            <p className="text-xs text-zinc-400">Auto-generated from Stage 4 Audio-First beats + 1280×720 bold text thumbnail generator.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-cinema-border bg-cinema-card px-3 py-1.5 text-xs text-zinc-200">
            <input
              type="checkbox"
              checked={Boolean(project.burnSubtitles)}
              onChange={(e) => onUpdateProject({ ...project, burnSubtitles: e.target.checked })}
              className="accent-amber-500"
            />
            Burn-In Subtitles (vs Soft Sub)
          </label>
          <button
            onClick={() => downloadSrtSubtitles(project)}
            className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-card px-3 py-1.5 text-xs text-zinc-200 hover:border-cinema-cyan"
          >
            <Download className="h-3.5 w-3.5" />
            Download .SRT
          </button>
          <button
            onClick={() => downloadSeoKit(project)}
            className="flex items-center gap-1.5 rounded-lg bg-cinema-accent px-3 py-1.5 text-xs font-semibold text-black"
          >
            <Download className="h-3.5 w-3.5" />
            Download SEO Kit
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-3">
          <h4 className="text-sm font-semibold text-white">YouTube Packaging & Thumbnail Composer</h4>
          <div>
            <div className="mb-1 text-xs text-zinc-400">High-CTR Title Options</div>
            <ul className="space-y-1 text-xs text-zinc-200">
              {(seo.titleOptions || []).map((t, i) => (
                <li key={i} className="rounded bg-cinema-bg p-2">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-xs text-zinc-400">
              <span>SEO Description & Chapters</span>
              <button onClick={() => copy('desc', seo.description)} className="flex items-center gap-1 text-zinc-300">
                {copied === 'desc' ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                Copy
              </button>
            </div>
            <textarea
              readOnly
              rows={4}
              value={seo.description || ''}
              className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2 text-xs text-zinc-200"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Thumbnail Prompt & Bold Overlay Text</span>
              {seo.thumbnailPrompt && (
                <button
                  onClick={() => setThumbUrl(buildPollinationsImageUrl(seo.thumbnailPrompt, { width: 1280, height: 720 }))}
                  className="flex items-center gap-1 rounded bg-cinema-cyan/20 px-2 py-0.5 text-[11px] font-semibold text-cinema-cyan hover:bg-cinema-cyan/30"
                >
                  <Sparkles className="h-3 w-3" /> Generate Base Image
                </button>
              )}
            </div>
            <div className="rounded-lg border border-cinema-border bg-cinema-bg p-2 text-xs text-zinc-300">
              {seo.thumbnailPrompt || 'Generate Stage 8 first.'}
            </div>
            {thumbUrl && (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={overlayText}
                    onChange={(e) => setOverlayText(e.target.value)}
                    placeholder="Bold Thumbnail Text (Bengali/English)..."
                    className="flex-1 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleComposeThumbnail}
                    className="rounded-lg bg-cinema-accent px-3 py-1.5 text-xs font-semibold text-black"
                  >
                    Add Bold Text
                  </button>
                </div>
                <canvas ref={canvasRef} width={1280} height={720} className="hidden" />
                <img
                  src={composedUrl || thumbUrl}
                  alt="YouTube Thumbnail"
                  className="w-full rounded-lg border border-cinema-border object-cover"
                />
                {composedUrl && (
                  <a
                    href={composedUrl}
                    download={`${project.id}_thumbnail_1280x720.png`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-black"
                  >
                    <Download className="h-3.5 w-3.5" /> Download 1280×720 Thumbnail (.png)
                  </a>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-cinema-border bg-cinema-card p-4 space-y-3">
          <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
            <FileText className="h-4 w-4 text-cinema-cyan" />
            Timed Subtitles (.srt) & Editing Plan
          </h4>
          <textarea
            rows={8}
            value={srtPreview}
            onChange={(e) => onUpdateProject({ ...project, srtContent: e.target.value })}
            className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2.5 font-mono text-[11px] text-zinc-300"
          />
          <div>
            <div className="mb-1 text-xs font-semibold text-zinc-300">QC Checklist</div>
            <ul className="list-inside list-disc space-y-1 text-xs text-zinc-400">
              {(seo.qcChecklist || []).map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
