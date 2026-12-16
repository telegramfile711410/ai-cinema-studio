const SETTINGS_KEY = 'ai_cinema_studio_settings_v3';

export const SUPPORTED_LANGUAGES = [
  { code: 'bn', label: 'বাংলা (Bengali)', geminiName: 'natural, evocative Bengali (বাংলা)', defaultEdgeVoice: 'bn-BD-NabanitaNeural' },
  { code: 'en', label: 'English', geminiName: 'English', defaultEdgeVoice: 'en-US-AndrewNeural' },
  { code: 'hi', label: 'हिन्दी (Hindi)', geminiName: 'natural, cinematic Hindi (हिन्दी)', defaultEdgeVoice: 'hi-IN-MadhurNeural' },
  { code: 'es', label: 'Español (Spanish)', geminiName: 'Spanish', defaultEdgeVoice: 'es-ES-AlvaroNeural' },
  { code: 'fr', label: 'Français (French)', geminiName: 'French', defaultEdgeVoice: 'fr-FR-HenriNeural' },
  { code: 'ar', label: 'العربية (Arabic)', geminiName: 'Arabic', defaultEdgeVoice: 'ar-SA-HamedNeural' },
  { code: 'ja', label: '日本語 (Japanese)', geminiName: 'Japanese', defaultEdgeVoice: 'ja-JP-KeitaNeural' }
];

export const EDGE_VOICES = [
  { id: 'bn-BD-NabanitaNeural', label: 'Bengali (BD) — Nabanita (Female)' },
  { id: 'bn-BD-PradeepNeural', label: 'Bengali (BD) — Pradeep (Male)' },
  { id: 'bn-IN-TanishaaNeural', label: 'Bengali (IN) — Tanishaa (Female)' },
  { id: 'bn-IN-BashkarNeural', label: 'Bengali (IN) — Bashkar (Male)' },
  { id: 'en-US-AndrewNeural', label: 'English (US) — Andrew (Cinematic Male)' },
  { id: 'en-US-AriaNeural', label: 'English (US) — Aria (Female)' },
  { id: 'hi-IN-MadhurNeural', label: 'Hindi (IN) — Madhur (Male)' },
  { id: 'hi-IN-SwaraNeural', label: 'Hindi (IN) — Swara (Female)' },
  { id: 'es-ES-AlvaroNeural', label: 'Spanish — Alvaro (Male)' },
  { id: 'fr-FR-HenriNeural', label: 'French — Henri (Male)' },
  { id: 'ar-SA-HamedNeural', label: 'Arabic — Hamed (Male)' },
  { id: 'ja-JP-KeitaNeural', label: 'Japanese — Keita (Male)' }
];

export const DEFAULT_SETTINGS = {
  GEMINI_API_KEY: '',
  YOUTUBE_API_KEY: '',
  GITHUB_TOKEN: '',
  GITHUB_REPO: '',
  GROQ_API_KEY: '',
  PEXELS_API_KEY: '',
  PIXABAY_API_KEY: '',
  ELEVENLABS_API_KEY: '',
  ELEVENLABS_VOICE_ID: '21m00Tcm4TlvDq8ikWAM',
  TELEGRAM_BOT_TOKEN: '',
  TELEGRAM_CHAT_ID: '',
  LLM_PROVIDER: 'gemini', // 'gemini' | 'github' | 'groq'
  GEMINI_MODEL_ID: 'gemini-2.5-flash',
  GITHUB_MODEL_ID: 'gpt-4o-mini',
  GROQ_MODEL_ID: 'llama-3.3-70b-versatile',
  TTS_PROVIDER: 'edge', // 'edge' (free) | 'gemini' | 'elevenlabs'
  EDGE_VOICE_ID: 'bn-BD-NabanitaNeural',
  TTS_MODEL_ID: 'gemini-2.5-flash-preview-tts',
  BRIDGE_URL: 'http://localhost:3456',
  N8N_WEBHOOK_URL: '',
  UI_LANGUAGE: 'bn'
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const merged = { ...loadSettings(), ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
  return merged;
}
