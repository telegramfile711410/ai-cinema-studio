import React, { useState } from 'react';
import { Search, Image, Video, Music, Sparkles, ExternalLink, Download } from 'lucide-react';
import {
  buildPollinationsImageUrl,
  searchFreeAudioArchive,
  searchNasaMedia,
  searchPexelsVideos,
  searchPixabayVideos,
  searchWikimediaImages
} from '../services/freeMediaService';

export default function FreeMediaHub() {
  const [source, setSource] = useState('pollinations');
  const [query, setQuery] = useState('ancient temple golden god rays cinematic');
  const [items, setItems] = useState([]);
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (source === 'pollinations') {
        setGeneratedUrl(buildPollinationsImageUrl(query, { width: 1280, height: 720 }));
        setItems([]);
      } else if (source === 'nasa') {
        setItems(await searchNasaMedia(query));
      } else if (source === 'wikimedia') {
        setItems(await searchWikimediaImages(query));
      } else if (source === 'archive') {
        setItems(await searchFreeAudioArchive(query));
      } else if (source === 'pexels') {
        setItems(await searchPexelsVideos(query));
      } else if (source === 'pixabay') {
        setItems(await searchPixabayVideos(query));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5 space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Sparkles className="h-5 w-5 text-cinema-cyan" />
            Free Media, AI Image & B-Roll Hub
          </h2>
          <p className="text-xs text-zinc-400">
            100% free sources: Pollinations AI (no key), NASA Open API (no key), Wikimedia Commons (no key), Internet Archive CC0 Audio (no key), plus Pexels & Pixabay 4K B-Roll.
          </p>
        </div>

        <form onSubmit={handleSearch} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white md:col-span-4"
          >
            <option value="pollinations">Pollinations AI Image (Free, No Key)</option>
            <option value="nasa">NASA Space & Sci-Fi (Free, No Key)</option>
            <option value="wikimedia">Wikimedia Historical Images (Free, No Key)</option>
            <option value="archive">Internet Archive CC0 BGM/SFX (Free, No Key)</option>
            <option value="pexels">Pexels 4K Stock Video (Free Key)</option>
            <option value="pixabay">Pixabay Stock Video (Free Key)</option>
          </select>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search B-roll, music, space, or enter AI image prompt..."
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white md:col-span-6"
          />

          <button
            type="submit"
            disabled={loading}
            className="flex items-center justify-center gap-1.5 rounded-lg bg-cinema-cyan px-4 py-2 text-sm font-semibold text-black hover:bg-cyan-300 md:col-span-2"
          >
            <Search className="h-4 w-4" />
            {loading ? 'Loading...' : source === 'pollinations' ? 'Generate' : 'Search'}
          </button>
        </form>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>
        )}
      </div>

      {generatedUrl && source === 'pollinations' && (
        <div className="rounded-2xl border border-cinema-border bg-cinema-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-cinema-accent">
              <Image className="h-4 w-4" /> Pollinations.ai Free Generation
            </span>
            <a
              href={generatedUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 rounded-lg border border-cinema-border px-3 py-1 text-xs text-zinc-200 hover:border-cinema-cyan"
            >
              <Download className="h-3.5 w-3.5" /> Open / Save Image
            </a>
          </div>
          <img src={generatedUrl} alt={query} className="max-h-[420px] w-full rounded-xl object-contain bg-black" />
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <div key={item.id} className="flex flex-col justify-between rounded-xl border border-cinema-border bg-cinema-card overflow-hidden">
            <div>
              {item.previewUrl && (
                <img src={item.previewUrl} alt={item.title} className="h-44 w-full object-cover" />
              )}
              <div className="p-4 space-y-1.5">
                <span className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-cinema-cyan">
                  {item.mediaType === 'audio' ? (
                    <Music className="h-3 w-3" />
                  ) : item.mediaType === 'video' ? (
                    <Video className="h-3 w-3" />
                  ) : (
                    <Image className="h-3 w-3" />
                  )}
                  {item.source}
                </span>
                <h3 className="line-clamp-2 text-sm font-semibold text-white">{item.title}</h3>
                {item.creator && <p className="text-xs text-zinc-400">{item.creator}</p>}
              </div>
            </div>
            <div className="border-t border-cinema-border p-3">
              <a
                href={item.downloadUrl || item.archiveUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-700"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open / Download Asset
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
