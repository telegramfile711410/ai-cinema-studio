import React, { useEffect, useState } from 'react';
import { Sparkles, Film, RefreshCw, Calendar, Zap } from 'lucide-react';

export default function DailyAutoTrends({ onCreateProjectFromTrend, onCreateShortFromTrend }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadTrends = async () => {
    setLoading(true);
    try {
      const res = await fetch(`./data/daily_trends.json?t=${Date.now()}`);
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // ignore if not generated yet
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrends();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cinema-border bg-cinema-panel p-5">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Sparkles className="h-5 w-5 text-cinema-accent" />
            Daily Auto-Research (GitHub Actions)
          </h2>
          <p className="text-xs text-zinc-400">
            Automatically populated daily by <code>scripts/trend_research.py</code> via GitHub Actions.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {data?.generatedAt && (
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <Calendar className="h-3.5 w-3.5" />
              Updated: {new Date(data.generatedAt).toLocaleString()}
            </span>
          )}
          <button
            onClick={loadTrends}
            className="flex items-center gap-1.5 rounded-lg border border-cinema-border px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload
          </button>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-cinema-border bg-cinema-panel p-8 text-center text-sm text-zinc-400">
          Loading daily research...
        </div>
      ) : !data?.topics?.length ? (
        <div className="rounded-xl border border-cinema-border bg-cinema-panel p-8 text-center text-sm text-zinc-400">
          No daily trends found yet. Run the GitHub Actions workflow <code>daily-trend-research.yml</code>.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.topics.map((topic, idx) => (
            <div key={idx} className="flex flex-col justify-between rounded-xl border border-cinema-border bg-cinema-card p-5">
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="rounded-full bg-cinema-accent/15 px-2.5 py-0.5 text-xs font-semibold text-cinema-accent">
                    #{idx + 1} • {topic.genre}
                  </span>
                  <span className="text-xs font-medium text-emerald-400">
                    Outlier {topic.outlierScore}x
                  </span>
                </div>
                <h3 className="text-base font-semibold text-white">{topic.movieConceptTitle || topic.sourceTitle}</h3>
                <p className="mt-2 text-xs text-zinc-300">{topic.viralHook}</p>
                <p className="mt-2 text-[11px] text-zinc-500">Source: {topic.sourceTitle}</p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() =>
                    onCreateProjectFromTrend({
                      title: topic.movieConceptTitle || topic.sourceTitle,
                      seedTopic: `${topic.movieConceptTitle}: ${topic.viralHook}`,
                      genre: topic.genre || 'Hollywood Sci-Fi',
                      durationMinutes: topic.suggestedDurationMin || 10
                    })
                  }
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cinema-accent px-3 py-2 text-xs font-semibold text-black hover:bg-amber-400"
                >
                  <Film className="h-3.5 w-3.5" />
                  Movie Plan
                </button>
                {onCreateShortFromTrend && (
                  <button
                    onClick={() =>
                      onCreateShortFromTrend({
                        seedTopic: `${topic.movieConceptTitle}: ${topic.viralHook}`,
                        genre: topic.genre || 'Hollywood Sci-Fi'
                      })
                    }
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-cinema-cyan px-3 py-2 text-xs font-semibold text-black hover:bg-cyan-300"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Make Short (9:16)
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
