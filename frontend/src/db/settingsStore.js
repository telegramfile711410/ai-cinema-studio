const SETTINGS_KEY = 'ai_cinema_studio_settings_v3';

export const DEFAULT_SETTINGS = {
  GEMINI_API_KEY: '',
  YOUTUBE_API_KEY: '',
  GITHUB_TOKEN: '',
  GITHUB_REPO: '',
  ELEVENLABS_API_KEY: '',
  ELEVENLABS_VOICE_ID: '21m00Tcm4TlvDq8ikWAM',
  TELEGRAM_BOT_TOKEN: '',
  TELEGRAM_CHAT_ID: '',
  GEMINI_MODEL_ID: 'gemini-2.5-flash',
  TTS_MODEL_ID: 'gemini-2.5-flash-preview-tts',
  BRIDGE_URL: 'http://localhost:3456',
  N8N_WEBHOOK_URL: '',
  UI_LANGUAGE: 'bn' // 'bn' (Bengali default) or 'en'
};

/**
 * Load lightweight user settings and API keys from localStorage.
 * Never stores heavy project or blob data.
 */
export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Persist lightweight settings to localStorage.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 */
export function saveSettings(partial) {
  const merged = { ...loadSettings(), ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
  return merged;
}
