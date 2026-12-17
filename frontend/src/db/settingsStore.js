const SETTINGS_KEY = 'ai_cinema_studio_settings_v3';

export const VIDEO_LANGUAGES = [
  {
    code: 'bn',
    label: 'Bengali (বাংলা)',
    geminiName: 'natural, evocative Bengali (বাংলা)',
    maleVoice: 'bn-IN-BashkarNeural',
    femaleVoice: 'bn-IN-TanishaaNeural',
    isIndic: true
  },
  {
    code: 'hi',
    label: 'Hindi (हिन्दी)',
    geminiName: 'natural, cinematic Hindi (हिन्दी)',
    maleVoice: 'hi-IN-MadhurNeural',
    femaleVoice: 'hi-IN-SwaraNeural',
    isIndic: true
  },
  {
    code: 'en-IN',
    label: 'English (India)',
    geminiName: 'natural Indian English',
    maleVoice: 'en-IN-PrabhatNeural',
    femaleVoice: 'en-IN-NeerjaNeural',
    isIndic: false
  },
  {
    code: 'en-US',
    label: 'English (US)',
    geminiName: 'cinematic US English',
    maleVoice: 'en-US-AndrewNeural',
    femaleVoice: 'en-US-AvaNeural',
    isIndic: false
  },
  {
    code: 'ta',
    label: 'Tamil (தமிழ்)',
    geminiName: 'natural, cinematic Tamil (தமிழ்)',
    maleVoice: 'ta-IN-ValluvarNeural',
    femaleVoice: 'ta-IN-PallaviNeural',
    isIndic: true
  },
  {
    code: 'te',
    label: 'Telugu (తెలుగు)',
    geminiName: 'natural, cinematic Telugu (తెలుగు)',
    maleVoice: 'te-IN-MohanNeural',
    femaleVoice: 'te-IN-ShrutiNeural',
    isIndic: true
  },
  {
    code: 'mr',
    label: 'Marathi (मराठी)',
    geminiName: 'natural, cinematic Marathi (मराठी)',
    maleVoice: 'mr-IN-ManoharNeural',
    femaleVoice: 'mr-IN-AarohiNeural',
    isIndic: true
  },
  {
    code: 'es',
    label: 'Spanish (Español)',
    geminiName: 'natural Spanish',
    maleVoice: 'es-ES-AlvaroNeural',
    femaleVoice: 'es-ES-ElviraNeural',
    isIndic: false
  },
  {
    code: 'custom',
    label: 'Custom Language',
    geminiName: 'Custom Language',
    maleVoice: 'en-US-AndrewNeural',
    femaleVoice: 'en-US-AvaNeural',
    isIndic: false
  }
];

export const SUPPORTED_LANGUAGES = VIDEO_LANGUAGES;

export const EDGE_VOICES = VIDEO_LANGUAGES.filter((l) => l.code !== 'custom').flatMap((l) => [
  { id: l.maleVoice, label: `${l.label} — Male (${l.maleVoice})` },
  { id: l.femaleVoice, label: `${l.label} — Female (${l.femaleVoice})` }
]);

export function resolveVideoLanguageInfo(videoLanguage = 'bn', voiceGender = 'Male', customLanguage = '') {
  const found = VIDEO_LANGUAGES.find((l) => l.code === videoLanguage) || VIDEO_LANGUAGES[0];
  const isFemale = String(voiceGender).toLowerCase() === 'female';
  const voice = isFemale ? found.femaleVoice : found.maleVoice;
  const geminiName =
    found.code === 'custom' && customLanguage?.trim() ? customLanguage.trim() : found.geminiName;
  return {
    ...found,
    geminiName,
    voice,
    voiceGender: isFemale ? 'Female' : 'Male'
  };
}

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
  LLM_PROVIDER: 'gemini',
  GEMINI_MODEL_ID: 'gemini-3.5-flash-lite',
  GITHUB_MODEL_ID: 'gpt-4o-mini',
  GROQ_MODEL_ID: 'llama-3.3-70b-versatile',
  TTS_PROVIDER: 'edge',
  EDGE_VOICE_ID: 'bn-IN-BashkarNeural',
  TTS_MODEL_ID: 'gemini-2.5-flash-preview-tts',
  BRIDGE_URL: 'http://localhost:3456',
  N8N_WEBHOOK_URL: '',
  UI_LANGUAGE: 'bn'
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (parsed.GEMINI_MODEL_ID === 'gemini-2.5-flash') {
      parsed.GEMINI_MODEL_ID = 'gemini-3.5-flash-lite';
    }
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const merged = { ...loadSettings(), ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
  return merged;
}
