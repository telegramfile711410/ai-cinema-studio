import React, { useState } from 'react';
import { Search, Flame, Film, RefreshCw, Database, Zap } from 'lucide-react';
import { searchYouTubeOutliers } from '../services/youtubeService';
import { GENRE_RULEBOOKS } from '../presets/cinemaPresets';

export default function TrendFinder({ onCreateProjectFromTrend, onCreateShortFromTrend }) {
  const [query, setQuery] = useState('Hindu mythology untold story');
  const [region, setRegion] = useState('IN');
  const [windowKey, setWindowKey] = useState('7d');
  const [suggestedGenre, setSuggestedGenre] = useState('Hindu Mythology');
  const [results, setResults] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await searchYouTubeOutliers({ query, region, windowKey, forceRefresh });
      setResults(res.items || []);
      setMeta({ fromCache: res.fromCache, fetchedAt: res.fetchedAt });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">YouTube Trend & Outlier Finder</h2>
            <p className="text-xs text-zinc-400">
              Quota-safe batched API (50 IDs/call) + 6-hour IndexedDB cache. Outlier Score = Views / Subscribers.
            </p>
          </div>
          {meta && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
              <Database className="h-3.5 w-3.5" />
              {meta.fromCache ? 'Served from 6h IndexedDB Cache' : 'Fresh API Fetch'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Niche / keyword..."
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white focus:border-cinema-accent focus:outline-none md:col-span-4"
          />
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white md:col-span-2"
          >
            <option value="IN">India (IN)</option>
            <option value="US">USA (US)</option>
            <option value="GLOBAL">Global</option>
          </select>
          <select
            value={windowKey}
            onChange={(e) => setWindowKey(e.target.value)}
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white md:col-span-2"
          >
            <option value="24h">Last 24 Hours</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
          </select>
          <select
            value={suggestedGenre}
            onChange={(e) => setSuggestedGenre(e.target.value)}
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white md:col-span-2"
          >
            {Object.keys(GENRE_RULEBOOKS).map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <div className="flex gap-2 md:col-span-2">
            <button
              onClick={() => handleSearch(false)}
              disabled={loading}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cinema-accent px-3 py-2 text-sm font-semibold text-black hover:bg-amber-400 disabled:opacity-50"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Searching...' : 'Search'}
            </button>
            <button
              onClick={() => handleSearch(true)}
              disabled={loading}
              title="Force Refresh (Bypass 6h Cache)"
              className="rounded-lg border border-cinema-border bg-cinema-bg p-2 text-zinc-300 hover:text-white"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {results.map((item) => (
          <div
            key={item.videoId}
            className="flex flex-col justify-between overflow-hidden rounded-xl border border-cinema-border bg-cinema-card"
          >
            <div>
              {item.thumbnail && (
                <img src={item.thumbnail} alt={item.title} className="h-44 w-full object-cover" />
              )}
              <div className="p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      item.outlierScore >= 3
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    <Flame className="h-3.5 w-3.5" />
                    Outlier: {item.outlierScore}x
                  </span>
                  <span className="text-xs text-zinc-400">
                    {item.views.toLocaleString()} views / {item.subscribers.toLocaleString()} subs
                  </span>
                </div>
                <h3 className="line-clamp-2 text-sm font-semibold text-white">{item.title}</h3>
                <p className="mt-1 text-xs text-zinc-400">{item.channelTitle}</p>
              </div>
            </div>

            <div className="flex gap-2 border-t border-cinema-border p-3">
              <button
                onClick={() =>
                  onCreateProjectFromTrend({
                    title: item.title,
                    seedTopic: `Inspired by viral outlier (${item.outlierScore}x): "${item.title}" by ${item.channelTitle}`,
                    genre: suggestedGenre
                  })
                }
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cinema-cyan/90 px-2.5 py-2 text-xs font-semibold text-black hover:bg-cinema-cyan"
              >
                <Film className="h-3.5 w-3.5" />
                Movie Plan
              </button>
              {onCreateShortFromTrend && (
                <button
                  onClick={() =>
                    onCreateShortFromTrend({
                      seedTopic: `Viral Short (${item.outlierScore}x): "${item.title}"`,
                      genre: suggestedGenre
                    })
                  }
                  className="flex items-center justify-center gap-1 rounded-lg bg-cinema-accent px-2.5 py-2 text-xs font-semibold text-black hover:bg-amber-400"
                >
                  <Zap className="h-3.5 w-3.5" />
                  Make Short (9:16)
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
