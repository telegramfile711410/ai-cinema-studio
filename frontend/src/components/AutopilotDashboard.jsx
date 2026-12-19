import React, { useEffect, useState } from 'react';
import {
  Rocket,
  Cpu,
  Download,
  Youtube,
  Pause,
  Play,
  Terminal,
  Wifi,
  WifiOff,
  Factory
} from 'lucide-react';
import {
  bridgePost,
  checkBridgeHealth,
  connectBridgeWebSocket,
  downloadFfmpegScripts,
  downloadFlowManifest,
  downloadSeoKit,
  downloadSrtSubtitles,
  getBridgeUrl
} from '../services/bridgeClient';
import { getProjectMediaBlobs, blobToDataUrl } from '../db/cinemaDb';
import { generateSrtFromBeats } from '../services/audioService';
import { loadSettings } from '../db/settingsStore';

export default function AutopilotDashboard({ project, onRunLongAutopilot, autopilotStatus }) {
  const [bridgeHealth, setBridgeHealth] = useState({ online: false });
  const [logs, setLogs] = useState([]);
  const [privacyStatus, setPrivacyStatus] = useState('private');
  const [colorGrade, setColorGrade] = useState('none');
  const [autoBgm, setAutoBgm] = useState('epic_drums');
  const [karaokeCaptions, setKaraokeCaptions] = useState(true);
  const [removeWatermark, setRemoveWatermark] = useState(true);
  const [videoEngineMode, setVideoEngineMode] = useState('auto_hybrid');
  const [wanColabUrl, setWanColabUrl] = useState(() => localStorage.getItem('wan_colab_url') || '');
  const [enginePreview, setEnginePreview] = useState(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState('');
  const [mcpServer, setMcpServer] = useState('flow');
  const [mcpToolName, setMcpToolName] = useState('flow_generate');
  const [mcpArgsJson, setMcpArgsJson] = useState('{}');
  const [mcpOutput, setMcpOutput] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let ws;
    const init = async () => {
      const h = await checkBridgeHealth();
      setBridgeHealth(h);
      if (h.online) {
        ws = connectBridgeWebSocket(
          (msg) => {
            setLogs((prev) => [`[${new Date().toLocaleTimeString()}] ${msg.message || JSON.stringify(msg)}`, ...prev].slice(0, 80));
          },
          (connected) => setBridgeHealth((prev) => ({ ...prev, online: connected }))
        );
      }
    };
    init();
    return () => ws?.close();
  }, []);

  const refreshBridge = async () => {
    const h = await checkBridgeHealth();
    setBridgeHealth(h);
  };

  const handleQueueBridgeProduction = async () => {
    setError('');
    setBusyAction('production');
    try {
      const blobs = await getProjectMediaBlobs(project.id);
      const refImages = {};
      const audioFiles = {};
      for (const b of blobs) {
        const dataUrl = await blobToDataUrl(b.blob);
        if (b.kind === 'reference_image') refImages[b.refId] = dataUrl;
        if (b.kind === 'audio_beat') audioFiles[b.refId] = dataUrl;
      }

      const res = await bridgePost('/api/autopilot/movie-run', {
        projectId: project.id,
        title: project.stage1?.title || project.title,
        aspectRatio: project.aspectRatio,
        format: project.aspectRatio === '9:16' ? 'shorts' : 'movie',
        videoLanguage: project.videoLanguage || 'bn',
        videoEngineMode,
        wanColabUrl,
        burnSubtitles: Boolean(project.burnSubtitles),
        karaokeCaptions,
        autoBgm,
        removeWatermark,
        colorGrade,
        srtContent: project.srtContent || generateSrtFromBeats(project.audioBeats || []),
        scenes: project.scenes || [],
        refImages,
        audioFiles
      });
      setLogs((prev) => [`[Bridge] Movie Autopilot started: ${res.jobId || 'OK'}`, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleDailyFactory = async () => {
    setError('');
    setBusyAction('daily');
    try {
      const settings = loadSettings();
      const res = await bridgePost('/api/autopilot/daily-run', {
        geminiApiKey: settings.GEMINI_API_KEY,
        geminiModelId: settings.GEMINI_MODEL_ID,
        telegramBotToken: settings.TELEGRAM_BOT_TOKEN,
        telegramChatId: settings.TELEGRAM_CHAT_ID,
        n8nWebhookUrl: settings.N8N_WEBHOOK_URL,
        privacyStatus
      });
      setLogs((prev) => [`[Bridge] Daily Factory triggered: ${res.status || 'started'}`, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleUploadDraft = async () => {
    setError('');
    setBusyAction('upload');
    try {
      const seo = project.stage8 || {};
      const res = await bridgePost('/api/youtube/upload-draft', {
        projectId: project.id,
        title: seo.titleOptions?.[0] || project.stage1?.title || project.title,
        description: seo.description || project.stage1?.logline || '',
        tags: seo.tags || [],
        privacyStatus // Strictly private or unlisted
      });
      setLogs((prev) => [`[YouTube Draft] Uploaded (${privacyStatus}): Video ID ${res.videoId || 'pending'}`, ...prev]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleResumeFlow = async () => {
    await bridgePost('/api/flow/resume', {}).catch((e) => setError(e.message));
  };

  const handlePauseFlow = async () => {
    await bridgePost('/api/flow/pause', {}).catch((e) => setError(e.message));
  };

  const handleListMcpTools = async () => {
    setError('');
    setBusyAction('mcp-list');
    try {
      const res = await bridgePost('/api/mcp/tools', { serverKey: mcpServer });
      setMcpOutput(JSON.stringify(res, null, 2));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const handleCallMcpTool = async () => {
    setError('');
    setBusyAction('mcp-call');
    try {
      const parsedArgs = JSON.parse(mcpArgsJson || '{}');
      const res = await bridgePost('/api/mcp/call', {
        serverKey: mcpServer,
        toolName: mcpToolName,
        args: parsedArgs
      });
      setMcpOutput(JSON.stringify(res, null, 2));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction('');
    }
  };

  const stage3Locked = Boolean(project.locks?.stage3);

  return (
    <div className="space-y-5">
      {/* Bridge Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cinema-border bg-cinema-panel p-4">
        <div className="flex items-center gap-3">
          {bridgeHealth.online ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Wifi className="h-3.5 w-3.5" />
              Bridge Connected ({bridgeHealth.phase || 'Idle • Low-RAM Safe'})
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
              <WifiOff className="h-3.5 w-3.5" />
              Bridge Offline — Manual Copy & Export Mode
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={refreshBridge}
            className="rounded-lg border border-cinema-border px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Re-check Bridge
          </button>
          {bridgeHealth.online && (
            <>
              <button
                onClick={handlePauseFlow}
                className="flex items-center gap-1 rounded-lg border border-cinema-border px-3 py-1.5 text-xs text-amber-300 hover:bg-zinc-800"
              >
                <Pause className="h-3.5 w-3.5" /> Pause Flow
              </button>
              <button
                onClick={handleResumeFlow}
                className="flex items-center gap-1 rounded-lg border border-cinema-border px-3 py-1.5 text-xs text-emerald-300 hover:bg-zinc-800"
              >
                <Play className="h-3.5 w-3.5" /> Resume Flow
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>
      )}

      {/* Dual Autopilot Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-cinema-border bg-cinema-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Rocket className="h-5 w-5 text-cinema-accent" />
            <h3 className="text-base font-semibold text-white">Mode 1: Long Movie Autopilot (5m – 2h)</h3>
          </div>
          <p className="text-xs text-zinc-400">
            Requires Stage 3 Character/World Bible locked. Runs Audio-First beats, batched scene & 9-point I2V prompts, then queues Flow AI + Last-Frame Extraction + Low-RAM FFmpeg Assembly.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              disabled={!stage3Locked || autopilotStatus?.running}
              onClick={onRunLongAutopilot}
              className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-xs font-semibold text-black hover:bg-amber-400 disabled:opacity-40"
            >
              <Cpu className="h-4 w-4" />
              {autopilotStatus?.running ? autopilotStatus.message : 'Run Full Movie Autopilot (Stages 4–8)'}
            </button>

            {bridgeHealth.online && (project.scenes?.length || 0) > 0 && (
              <>
                <select
                  value={colorGrade}
                  onChange={(e) => setColorGrade(e.target.value)}
                  className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white"
                >
                  <option value="none">FFmpeg Grade: Natural</option>
                  <option value="teal-amber">Teal & Amber (Sci-Fi)</option>
                  <option value="golden-myth">Golden Myth (Epic)</option>
                  <option value="noir-thriller">Noir Thriller</option>
                  <option value="ghibli-warm">Ghibli Warm</option>
                </select>
                <select
                  value={autoBgm}
                  onChange={(e) => setAutoBgm(e.target.value)}
                  className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white"
                >
                  <option value="none">Auto BGM: Off</option>
                  <option value="epic_drums">Auto BGM: Epic War Drums</option>
                  <option value="mystic_drone">Auto BGM: Mystic Drone</option>
                  <option value="scifi_pulse">Auto BGM: Sci-Fi Pulse</option>
                </select>
                <label className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-zinc-200">
                  <input
                    type="checkbox"
                    checked={karaokeCaptions}
                    onChange={(e) => setKaraokeCaptions(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Karaoke (.ass)
                </label>
                <label className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-zinc-200">
                  <input
                    type="checkbox"
                    checked={removeWatermark}
                    onChange={(e) => setRemoveWatermark(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Remove Veo Watermark
                </label>
                <select
                  value={videoEngineMode}
                  onChange={(e) => setVideoEngineMode(e.target.value)}
                  className="rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white"
                >
                  <option value="auto_hybrid">Engine: Auto Hybrid (Flow + Wan 2.1)</option>
                  <option value="wan_only">Engine: 100% Wan 2.1 Free (0 Video Cr)</option>
                  <option value="flow_only">Engine: 100% Google Flow</option>
                </select>
                {videoEngineMode !== 'flow_only' && (
                  <input
                    type="url"
                    value={wanColabUrl}
                    onChange={(e) => {
                      setWanColabUrl(e.target.value);
                      localStorage.setItem('wan_colab_url', e.target.value);
                    }}
                    placeholder="Wan 2.1 Colab URL (https://...trycloudflare.com)"
                    className="w-64 rounded-lg border border-cinema-border bg-cinema-bg px-2.5 py-2 text-xs text-white placeholder:text-zinc-500"
                  />
                )}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await bridgePost('/api/wan/classify', {
                        scenes: project.scenes || [],
                        mode: videoEngineMode
                      });
                      setEnginePreview(res);
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                  className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300"
                >
                  Check Flow vs Wan Split
                </button>
                <button
                  onClick={handleQueueBridgeProduction}
                  disabled={busyAction === 'production'}
                  className="flex items-center gap-2 rounded-lg bg-cinema-cyan px-4 py-2 text-xs font-semibold text-black hover:bg-cyan-300 disabled:opacity-50"
                >
                  Execute Hybrid Video + FFmpeg on Bridge
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewVideoUrl(`${getBridgeUrl()}/api/projects/${project.id}/video?t=${Date.now()}`)}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300"
                >
                  Preview Final Video
                </button>
              </>
            )}
          </div>
          {!stage3Locked && (
            <p className="text-[11px] text-amber-400">Lock Stage 3 Bible first to enable Full Movie Autopilot.</p>
          )}
          {enginePreview && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-zinc-200 space-y-1">
              <div className="font-semibold text-amber-300">
                Hybrid Split: {enginePreview.flowScenes} Flow (~{enginePreview.estimatedFlowCredits} cr) | {enginePreview.wanScenes} Wan 2.1 Free (Saved {enginePreview.creditsSavedByWan} cr!)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1 text-[11px] text-zinc-300">
                {(enginePreview.plan || []).map((p) => (
                  <div key={p.sceneId}>
                    Scene {p.sceneId}: <span className={p.engine === 'wan' ? 'text-emerald-400 font-semibold' : 'text-cyan-300 font-semibold'}>{p.engine.toUpperCase()}</span> — {p.reason}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-cinema-border bg-cinema-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Factory className="h-5 w-5 text-cinema-cyan" />
            <h3 className="text-base font-semibold text-white">Mode 2: Daily Hands-Free Video Factory & Draft Upload</h3>
          </div>
          <p className="text-xs text-zinc-400">
            Picks #1 daily outlier from <code>daily_trends.json</code>, builds a 1–5 min video package, renders via Flow AI + FFmpeg, and uploads strictly as a Private/Unlisted YouTube Draft.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <select
              value={privacyStatus}
              onChange={(e) => setPrivacyStatus(e.target.value)}
              className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-white"
            >
              <option value="private">Draft: Private (Safe)</option>
              <option value="unlisted">Draft: Unlisted</option>
            </select>

            <button
              disabled={!bridgeHealth.online || busyAction === 'daily'}
              onClick={handleDailyFactory}
              className="flex items-center gap-2 rounded-lg border border-cinema-cyan/50 bg-cinema-cyan/15 px-3.5 py-2 text-xs font-semibold text-cinema-cyan hover:bg-cinema-cyan/25 disabled:opacity-40"
            >
              Run Daily Factory
            </button>

            <button
              disabled={!bridgeHealth.online || busyAction === 'upload'}
              onClick={handleUploadDraft}
              className="flex items-center gap-2 rounded-lg bg-red-600/90 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-40"
            >
              <Youtube className="h-4 w-4" />
              Upload Project Draft
            </button>
          </div>
        </div>
      </div>

      {previewVideoUrl && (
        <div className="rounded-2xl border border-emerald-500/30 bg-cinema-panel p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-emerald-300">Final Rendered Video Preview</span>
            <a
              href={previewVideoUrl}
              download={`${project.id}_final.mp4`}
              className="rounded bg-emerald-500 px-3 py-1 font-semibold text-black"
            >
              Download MP4
            </a>
          </div>
          <video controls src={previewVideoUrl} className="max-h-[420px] w-full rounded-xl bg-black" />
        </div>
      )}

      {/* MCP Automation Bridge (Flow / FFmpeg / Playwright MCP) */}
      <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">MCP Automation Bridge (Flow / FFmpeg / Playwright MCP)</h3>
            <p className="text-xs text-zinc-400">
              Invoke local stdio MCP servers directly from the Web Studio via <code>bridge-server/mcp-servers.json</code>.
            </p>
          </div>
          {project.scenes?.[0] && (
            <button
              type="button"
              onClick={() => {
                setMcpServer('flow');
                setMcpToolName('flow_generate');
                setMcpArgsJson(
                  JSON.stringify(
                    {
                      prompt: project.scenes[0].i2vPrompt || project.scenes[0].imagePrompt,
                      aspectRatio: project.aspectRatio || '16:9'
                    },
                    null,
                    2
                  )
                );
              }}
              className="rounded-lg border border-cinema-cyan/40 bg-cinema-cyan/10 px-3 py-1 text-xs text-cinema-cyan hover:bg-cinema-cyan/20"
            >
              Load Scene #1 into Flow MCP
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-12">
          <select
            value={mcpServer}
            onChange={(e) => setMcpServer(e.target.value)}
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-white md:col-span-3"
          >
            <option value="flow">Google Flow MCP (flow)</option>
            <option value="ffmpeg">FFmpeg MCP (ffmpeg)</option>
            <option value="playwright">Playwright MCP (playwright)</option>
          </select>
          <input
            type="text"
            value={mcpToolName}
            onChange={(e) => setMcpToolName(e.target.value)}
            placeholder="Tool name (e.g. flow_generate)"
            className="rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-xs text-white md:col-span-4"
          />
          <button
            disabled={!bridgeHealth.online || busyAction === 'mcp-list'}
            onClick={handleListMcpTools}
            className="rounded-lg border border-cinema-border bg-cinema-card px-3 py-2 text-xs text-zinc-200 hover:border-cinema-accent disabled:opacity-40 md:col-span-2"
          >
            List Tools
          </button>
          <button
            disabled={!bridgeHealth.online || busyAction === 'mcp-call'}
            onClick={handleCallMcpTool}
            className="rounded-lg bg-cinema-accent px-3 py-2 text-xs font-semibold text-black hover:bg-amber-400 disabled:opacity-40 md:col-span-3"
          >
            Run MCP Tool
          </button>
        </div>

        <textarea
          rows={3}
          value={mcpArgsJson}
          onChange={(e) => setMcpArgsJson(e.target.value)}
          placeholder='{"prompt": "..."}'
          className="w-full rounded-lg border border-cinema-border bg-cinema-bg p-2.5 font-mono text-[11px] text-zinc-200"
        />

        {mcpOutput && (
          <pre className="max-h-40 overflow-y-auto rounded-lg border border-cinema-border bg-black/70 p-2.5 font-mono text-[11px] text-emerald-300">
            {mcpOutput}
          </pre>
        )}
      </div>

      {/* Offline / Cloud-Only Fallback Downloads */}
      <div className="rounded-2xl border border-cinema-border bg-cinema-panel p-5">
        <h3 className="mb-2 text-sm font-semibold text-white">Cloud-Only / Offline Export Pack</h3>
        <p className="mb-3 text-xs text-zinc-400">
          Use these 1-click exports when running from GitHub Pages without the local bridge server.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => downloadFlowManifest(project)}
            className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-card px-3 py-2 text-xs text-zinc-200 hover:border-cinema-accent"
          >
            <Download className="h-3.5 w-3.5 text-cinema-accent" />
            Flow AI Batch Manifest (.json)
          </button>
          <button
            onClick={() => downloadSrtSubtitles(project)}
            className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-card px-3 py-2 text-xs text-zinc-200 hover:border-cinema-cyan"
          >
            <Download className="h-3.5 w-3.5 text-cinema-cyan" />
            Subtitles (.srt)
          </button>
          <button
            onClick={() => downloadSeoKit(project)}
            className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-card px-3 py-2 text-xs text-zinc-200 hover:border-emerald-400"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            YouTube SEO Kit (.txt)
          </button>
          <button
            onClick={() => downloadFfmpegScripts(project)}
            className="flex items-center gap-1.5 rounded-lg border border-cinema-border bg-cinema-card px-3 py-2 text-xs text-zinc-200 hover:border-purple-400"
          >
            <Download className="h-3.5 w-3.5 text-purple-400" />
            FFmpeg Render Scripts (.bat & .sh)
          </button>
        </div>
      </div>

      {/* Live WebSocket Logs */}
      <div className="rounded-2xl border border-cinema-border bg-black/70 p-4">
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-zinc-300">
          <Terminal className="h-4 w-4 text-cinema-cyan" />
          Bridge & Automation Live Stream
        </div>
        <div className="max-h-52 overflow-y-auto font-mono text-[11px] text-zinc-400 space-y-1">
          {logs.length === 0 ? (
            <div>Waiting for bridge events...</div>
          ) : (
            logs.map((line, i) => <div key={i}>{line}</div>)
          )}
        </div>
      </div>
    </div>
  );
}
