import React, { useState } from 'react';
import { X, Save, Key, Cpu, CloudUpload } from 'lucide-react';
import { EDGE_VOICES, loadSettings, saveSettings } from '../db/settingsStore';

export default function SettingsModal({ isOpen, onClose, onSaved }) {
  const [form, setForm] = useState(() => loadSettings());

  if (!isOpen) return null;

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    const updated = saveSettings(form);
    onSaved?.(updated);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-cinema-border bg-cinema-panel p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-cinema-border pb-3">
          <div className="flex items-center gap-2">
            <Key className="h-5 w-5 text-cinema-accent" />
            <h2 className="text-lg font-semibold text-white">Studio Settings, Free AI Backups & API Keys</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-xs text-amber-200">
          Security: Keys are stored strictly in your browser&apos;s <code>localStorage</code>. You can also use <strong>Free Edge TTS</strong> (no key), <strong>Pollinations AI</strong> (no key), and <strong>GitHub Models</strong> (free with your GitHub Token).
        </p>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Primary AI / LLM Provider</label>
              <select
                value={form.LLM_PROVIDER}
                onChange={(e) => handleChange('LLM_PROVIDER', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              >
                <option value="gemini">Google Gemini (Default + Auto-Fallback)</option>
                <option value="github">GitHub Models (Free with GitHub Token)</option>
                <option value="groq">Groq Free Tier (Llama 3.3)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">TTS Voice Provider</label>
              <select
                value={form.TTS_PROVIDER}
                onChange={(e) => handleChange('TTS_PROVIDER', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              >
                <option value="edge">Microsoft Edge TTS (100% Free, No Key)</option>
                <option value="gemini">Gemini TTS</option>
                <option value="elevenlabs">ElevenLabs TTS</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Gemini API Key</label>
              <input
                type="password"
                value={form.GEMINI_API_KEY}
                onChange={(e) => handleChange('GEMINI_API_KEY', e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white focus:border-cinema-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">YouTube Data API v3 Key</label>
              <input
                type="password"
                value={form.YOUTUBE_API_KEY}
                onChange={(e) => handleChange('YOUTUBE_API_KEY', e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white focus:border-cinema-accent focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Cpu className="h-3.5 w-3.5 text-cinema-cyan" />
                Gemini Director Model ID
              </label>
              <div className="mb-1.5 flex flex-wrap gap-1.5">
                {['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-pro'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleChange('GEMINI_MODEL_ID', preset)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      form.GEMINI_MODEL_ID === preset
                        ? 'bg-cinema-cyan text-black'
                        : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={form.GEMINI_MODEL_ID}
                onChange={(e) => handleChange('GEMINI_MODEL_ID', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Default Free Edge TTS Voice</label>
              <select
                value={form.EDGE_VOICE_ID}
                onChange={(e) => handleChange('EDGE_VOICE_ID', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              >
                {EDGE_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <CloudUpload className="h-3.5 w-3.5 text-emerald-400" />
                GitHub Token (Repo Sync + Free GitHub Models)
              </label>
              <input
                type="password"
                value={form.GITHUB_TOKEN}
                onChange={(e) => handleChange('GITHUB_TOKEN', e.target.value)}
                placeholder="ghp_..."
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">GitHub Models ID (Backup AI)</label>
              <input
                type="text"
                value={form.GITHUB_MODEL_ID}
                onChange={(e) => handleChange('GITHUB_MODEL_ID', e.target.value)}
                placeholder="gpt-4o-mini"
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Groq Free API Key (Optional)</label>
              <input
                type="password"
                value={form.GROQ_API_KEY}
                onChange={(e) => handleChange('GROQ_API_KEY', e.target.value)}
                placeholder="gsk_..."
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">GitHub Backup Repo (owner/repo)</label>
              <input
                type="text"
                value={form.GITHUB_REPO}
                onChange={(e) => handleChange('GITHUB_REPO', e.target.value)}
                placeholder="username/my-cinema-backups"
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Pexels Free API Key (4K B-Roll)</label>
              <input
                type="password"
                value={form.PEXELS_API_KEY}
                onChange={(e) => handleChange('PEXELS_API_KEY', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Pixabay Free API Key (B-Roll)</label>
              <input
                type="password"
                value={form.PIXABAY_API_KEY}
                onChange={(e) => handleChange('PIXABAY_API_KEY', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">ElevenLabs API Key (Optional)</label>
              <input
                type="password"
                value={form.ELEVENLABS_API_KEY}
                onChange={(e) => handleChange('ELEVENLABS_API_KEY', e.target.value)}
                placeholder="sk_..."
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Local Bridge Server URL</label>
              <input
                type="text"
                value={form.BRIDGE_URL}
                onChange={(e) => handleChange('BRIDGE_URL', e.target.value)}
                placeholder="http://localhost:3456"
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">n8n Webhook URL (Optional)</label>
              <input
                type="text"
                value={form.N8N_WEBHOOK_URL}
                onChange={(e) => handleChange('N8N_WEBHOOK_URL', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Telegram Bot Token (Optional)</label>
              <input
                type="password"
                value={form.TELEGRAM_BOT_TOKEN}
                onChange={(e) => handleChange('TELEGRAM_BOT_TOKEN', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Telegram Chat ID (Optional)</label>
              <input
                type="text"
                value={form.TELEGRAM_CHAT_ID}
                onChange={(e) => handleChange('TELEGRAM_CHAT_ID', e.target.value)}
                className="w-full rounded-lg border border-cinema-border bg-cinema-bg px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-cinema-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-cinema-border px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 rounded-lg bg-cinema-accent px-4 py-2 text-sm font-semibold text-black hover:bg-amber-400"
            >
              <Save className="h-4 w-4" />
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
