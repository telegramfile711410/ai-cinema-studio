import React, { useEffect, useState } from 'react';
import {
  Clapperboard,
  TrendingUp,
  Sparkles,
  Rocket,
  Settings,
  Plus,
  Download,
  Upload,
  CloudUpload,
  Globe,
  Image,
  Zap
} from 'lucide-react';
import {
  exportProjectAsJson,
  importProjectFromJson,
  listProjects,
  saveProject
} from './db/cinemaDb';
import { loadSettings, saveSettings, SUPPORTED_LANGUAGES } from './db/settingsStore';
import {
  computeMovieParts,
  generateBatchedScenes,
  generateStage4AudioBeats,
  generateStage8SeoAndPlan
} from './services/geminiService';
import { syncProjectToGitHub } from './services/githubSyncService';
import TrendFinder from './components/TrendFinder';
import DailyAutoTrends from './components/DailyAutoTrends';
import FreeMediaHub from './components/FreeMediaHub';
import ShortsStudio from './components/ShortsStudio';
import NineStageStepper from './components/NineStageStepper';
import AutopilotDashboard from './components/AutopilotDashboard';
import SettingsModal from './components/SettingsModal';

function createBlankProject(overrides = {}) {
  return {
    id: `proj_${Date.now()}`,
    title: overrides.title || 'Untitled AI Cinema Epic',
    seedTopic: overrides.seedTopic || '',
    genre: overrides.genre || 'Hindu Mythology',
    videoLanguage: overrides.videoLanguage || loadSettings().UI_LANGUAGE || 'bn',
    durationMinutes: overrides.durationMinutes || 10,
    aspectRatio: overrides.aspectRatio || '16:9',
    targetPlatform: 'google-flow-ai',
    ttsSpeed: 1.12,
    burnSubtitles: false,
    currentStage: 1,
    locks: {},
    cinemaDefaults: {},
    stage1: overrides.stage1 || undefined,
    audioBeats: [],
    scenes: overrides.scenes || [],
    updatedAt: Date.now()
  };
}

export default function App() {
  const [tab, setTab] = useState('studio');
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [shortsSeed, setShortsSeed] = useState(null);
  const [uiLang, setUiLang] = useState(() => loadSettings().UI_LANGUAGE || 'bn');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [autopilotStatus, setAutopilotStatus] = useState({ running: false, message: '' });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  useEffect(() => {
    (async () => {
      const list = await listProjects();
      if (list.length > 0) {
        setProjects(list);
        setActiveProject(list[0]);
      } else {
        const initial = await saveProject(createBlankProject());
        setProjects([initial]);
        setActiveProject(initial);
      }
    })();
  }, []);

  const updateProject = async (updated) => {
    const saved = await saveProject(updated);
    setActiveProject(saved);
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
    });
    return saved;
  };

  const handleNewProject = async (overrides = {}) => {
    const proj = await saveProject(createBlankProject(overrides));
    setProjects((prev) => [proj, ...prev]);
    setActiveProject(proj);
    setTab('studio');
  };

  const handleCreateShortFromTrend = (seed) => {
    setShortsSeed({ ...seed, _ts: Date.now() });
    setTab('shorts');
  };

  const handleToggleLang = (code) => {
    setUiLang(code);
    saveSettings({ UI_LANGUAGE: code });
  };

  const handleExportProject = async () => {
    if (!activeProject) return;
    const json = await exportProjectAsJson(activeProject.id);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeProject.id}_backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Project exported as .json');
  };

  const handleImportProject = async (file) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = await importProjectFromJson(text);
      setProjects(await listProjects());
      setActiveProject(imported);
      showToast(`Imported "${imported.title}"`);
    } catch (err) {
      showToast(`Import failed: ${err.message}`);
    }
  };

  const handleGitHubSync = async () => {
    if (!activeProject) return;
    try {
      await syncProjectToGitHub(activeProject);
      showToast('Synced project & locked Bibles to GitHub!');
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleRunLongAutopilot = async () => {
    if (!activeProject?.locks?.stage3) return;
    setAutopilotStatus({ running: true, message: 'Starting Long Movie Autopilot...' });
    let proj = { ...activeProject };
    try {
      const parts = computeMovieParts(proj.durationMinutes);
      let allBeats = [];
      let allScenes = [];
      let continuity = proj.continuityState || null;

      for (const p of parts) {
        setAutopilotStatus({ running: true, message: `Part ${p.partNumber}/${parts.length}: Audio-First Beats...` });
        const beatRes = await generateStage4AudioBeats(proj, p.partNumber, uiLang);
        const partBeats = (beatRes.beats || []).map((b) => ({ ...b, partNumber: p.partNumber }));
        allBeats = [...allBeats, ...partBeats];
        proj = await updateProject({ ...proj, audioBeats: allBeats, locks: { ...proj.locks, stage4: true } });

        setAutopilotStatus({ running: true, message: `Part ${p.partNumber}/${parts.length}: Batched Scenes & I2V...` });
        const sceneRes = await generateBatchedScenes({
          project: proj,
          partNumber: p.partNumber,
          beats: partBeats,
          uiLang,
          existingContinuity: continuity,
          onBatchProgress: ({ batchNum, totalBatches }) =>
            setAutopilotStatus({
              running: true,
              message: `Part ${p.partNumber}: Batch ${batchNum}/${totalBatches}...`
            })
        });
        allScenes = [...allScenes, ...sceneRes.scenes];
        continuity = sceneRes.continuityState;
        proj = await updateProject({
          ...proj,
          scenes: allScenes,
          continuityState: continuity,
          locks: { ...proj.locks, stage5: true, stage6: true, stage7: true }
        });
      }

      setAutopilotStatus({ running: true, message: 'Generating Subtitles & YouTube SEO Kit...' });
      const stage8 = await generateStage8SeoAndPlan(proj, uiLang);
      await updateProject({ ...proj, stage8, locks: { ...proj.locks, stage8: true } });
      showToast('Full Movie Autopilot (Stages 4–8) complete! Ready for Bridge execution.');
    } catch (err) {
      showToast(`Autopilot stopped: ${err.message}`);
    } finally {
      setAutopilotStatus({ running: false, message: '' });
    }
  };

  return (
    <div className="min-h-screen bg-cinema-bg text-zinc-100">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-cinema-border bg-cinema-panel/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cinema-accent text-black">
              <Clapperboard className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">Universal AI Cinema Studio V3.0</h1>
              <p className="text-[11px] text-zinc-400">5m–120m Films • Audio-First • Google Flow AI</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeProject?.id || ''}
              onChange={(e) => {
                const found = projects.find((p) => p.id === e.target.value);
                if (found) setActiveProject(found);
              }}
              className="max-w-[200px] rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-1.5 text-xs text-white"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.stage1?.title || p.title} ({p.durationMinutes}m)
                </option>
              ))}
            </select>

            <button
              onClick={() => handleNewProject()}
              className="flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-card px-2.5 py-1.5 text-xs text-zinc-200 hover:border-cinema-accent"
            >
              <Plus className="h-3.5 w-3.5" /> New
            </button>

            <div
              className="flex items-center gap-1 rounded-lg border border-cinema-border bg-cinema-card px-2 py-1 text-xs text-zinc-200"
              title="Select Creative & Voice Language"
            >
              <Globe className="h-3.5 w-3.5 text-cinema-cyan" />
              <select
                value={uiLang}
                onChange={(e) => handleToggleLang(e.target.value)}
                className="bg-transparent text-xs text-zinc-100 focus:outline-none"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-cinema-panel text-white">
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleExportProject}
              title="Export Project (.json)"
              className="rounded-lg border border-cinema-border bg-cinema-card p-1.5 text-zinc-300 hover:text-white"
            >
              <Download className="h-4 w-4" />
            </button>

            <label
              title="Import Project (.json)"
              className="cursor-pointer rounded-lg border border-cinema-border bg-cinema-card p-1.5 text-zinc-300 hover:text-white"
            >
              <Upload className="h-4 w-4" />
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => handleImportProject(e.target.files?.[0])}
              />
            </label>

            <button
              onClick={handleGitHubSync}
              title="Sync Project & Bibles to GitHub"
              className="rounded-lg border border-cinema-border bg-cinema-card p-1.5 text-emerald-400 hover:text-emerald-300"
            >
              <CloudUpload className="h-4 w-4" />
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700"
            >
              <Settings className="h-3.5 w-3.5 text-cinema-accent" />
              Settings
            </button>
          </div>
        </div>

        {/* Module Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 px-4 pb-2">
          {[
            { id: 'studio', label: 'Cinema Studio (9-Stage)', icon: Clapperboard },
            { id: 'shorts', label: 'Shorts Studio (9:16)', icon: Zap },
            { id: 'trends', label: 'YouTube Outlier Finder', icon: TrendingUp },
            { id: 'daily', label: 'Daily Auto-Research', icon: Sparkles },
            { id: 'media', label: 'Free Media & B-Roll', icon: Image },
            { id: 'autopilot', label: 'Autopilot & Bridge', icon: Rocket }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tab === item.id ? 'bg-cinema-accent text-black font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-cinema-accent/40 bg-cinema-panel px-4 py-2.5 text-xs font-medium text-amber-200 shadow-xl">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-7xl p-4 md:p-6">
        {tab === 'studio' && activeProject && (
          <NineStageStepper project={activeProject} uiLang={uiLang} onUpdateProject={updateProject} />
        )}
        {tab === 'shorts' && <ShortsStudio initialSeed={shortsSeed} onSaveToFullStudio={handleNewProject} />}
        {tab === 'trends' && (
          <TrendFinder onCreateProjectFromTrend={handleNewProject} onCreateShortFromTrend={handleCreateShortFromTrend} />
        )}
        {tab === 'daily' && (
          <DailyAutoTrends
            onCreateProjectFromTrend={handleNewProject}
            onCreateShortFromTrend={handleCreateShortFromTrend}
          />
        )}
        {tab === 'media' && <FreeMediaHub />}
        {tab === 'autopilot' && activeProject && (
          <AutopilotDashboard
            project={activeProject}
            onRunLongAutopilot={handleRunLongAutopilot}
            autopilotStatus={autopilotStatus}
          />
        )}
      </main>

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
