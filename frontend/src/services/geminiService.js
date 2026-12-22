import { loadSettings, resolveVideoLanguageInfo } from '../db/settingsStore';
import { buildCinemaDirectorDirective, GENRE_RULEBOOKS } from '../presets/cinemaPresets';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const GITHUB_MODELS_URL = 'https://models.inference.ai.azure.com/chat/completions';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseJsonSafe(rawText) {
  try {
    return JSON.parse(rawText);
  } catch {
    const cleaned = String(rawText || '')
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  }
}

async function callOpenAiCompatibleJson({ url, apiKey, model, prompt, systemInstruction, signal }) {
  const messages = [];
  if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });
  messages.push({ role: 'user', content: `${prompt}\n\nRespond ONLY with valid JSON.` });

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.7,
      response_format: { type: 'json_object' }
    }),
    signal
  });
  if (!res.ok) {
    throw new Error(`LLM API Error (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty JSON response from LLM.');
  return parseJsonSafe(content);
}

/**
 * Call configured LLM (Gemini default, with GitHub Models / Groq free-tier support & auto-fallback on 429).
 */
export async function callGeminiJson({
  prompt,
  systemInstruction,
  responseSchema,
  modelOverride,
  signal,
  maxRetries = 5,
  onRetry
}) {
  const settings = loadSettings();
  const provider = settings.LLM_PROVIDER || 'gemini';

  if (provider === 'github') {
    if (!settings.GITHUB_TOKEN?.trim()) {
      throw new Error('GITHUB_TOKEN is required for GitHub Models. Add it in Settings.');
    }
    return callOpenAiCompatibleJson({
      url: GITHUB_MODELS_URL,
      apiKey: settings.GITHUB_TOKEN.trim(),
      model: settings.GITHUB_MODEL_ID || 'gpt-4o-mini',
      prompt,
      systemInstruction,
      signal
    });
  }

  if (provider === 'groq') {
    if (!settings.GROQ_API_KEY?.trim()) {
      throw new Error('GROQ_API_KEY is required for Groq Free Tier. Add it in Settings.');
    }
    return callOpenAiCompatibleJson({
      url: GROQ_URL,
      apiKey: settings.GROQ_API_KEY.trim(),
      model: settings.GROQ_MODEL_ID || 'llama-3.3-70b-versatile',
      prompt,
      systemInstruction,
      signal
    });
  }

  const apiKey = settings.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    // Auto-fallback if user only configured GITHUB_TOKEN or GROQ_API_KEY
    if (settings.GITHUB_TOKEN?.trim()) {
      return callOpenAiCompatibleJson({
        url: GITHUB_MODELS_URL,
        apiKey: settings.GITHUB_TOKEN.trim(),
        model: settings.GITHUB_MODEL_ID || 'gpt-4o-mini',
        prompt,
        systemInstruction,
        signal
      });
    }
    if (settings.GROQ_API_KEY?.trim()) {
      return callOpenAiCompatibleJson({
        url: GROQ_URL,
        apiKey: settings.GROQ_API_KEY.trim(),
        model: settings.GROQ_MODEL_ID || 'llama-3.3-70b-versatile',
        prompt,
        systemInstruction,
        signal
      });
    }
    throw new Error('GEMINI_API_KEY is missing. Please add it in Settings (or configure GitHub Token / Groq Key).');
  }

  const modelId = modelOverride || settings.GEMINI_MODEL_ID || 'gemini-3.5-flash-lite';
  const url = `${GEMINI_BASE}/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const generationConfig = {
    responseMimeType: 'application/json',
    temperature: 0.7
  };
  if (responseSchema) {
    generationConfig.responseSchema = responseSchema;
  }

  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig
  };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }

  let attempt = 0;
  while (true) {
    if (signal?.aborted) {
      throw new DOMException('Paused or aborted by user', 'AbortError');
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal
    });

    if (res.status === 429 || res.status === 503) {
      attempt += 1;
      if (attempt > maxRetries) {
        // Fallback to GitHub Models or Groq if configured
        if (settings.GITHUB_TOKEN?.trim()) {
          return callOpenAiCompatibleJson({
            url: GITHUB_MODELS_URL,
            apiKey: settings.GITHUB_TOKEN.trim(),
            model: settings.GITHUB_MODEL_ID || 'gpt-4o-mini',
            prompt,
            systemInstruction,
            signal
          });
        }
        const errText = await res.text();
        throw new Error(`Gemini rate limit (${res.status}) exceeded after ${maxRetries} retries: ${errText}`);
      }
      const backoffMs = Math.min(32000, 1500 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 500);
      onRetry?.({ attempt, maxRetries, waitMs: backoffMs, status: res.status });
      await sleep(backoffMs);
      continue;
    }

    if (res.status === 404 && modelId !== 'gemini-3.5-flash-lite') {
      return callGeminiJson({
        prompt,
        systemInstruction,
        responseSchema,
        modelOverride: 'gemini-3.5-flash-lite',
        signal,
        maxRetries,
        onRetry
      });
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini API Error (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Gemini returned an empty response.');
    }

    return parseJsonSafe(rawText);
  }
}

export function computeMovieParts(durationMinutes) {
  const mins = Math.max(1, Math.min(120, Number(durationMinutes) || 10));
  if (mins <= 12) {
    return [{ partNumber: 1, title: 'Part 1: Complete Film', targetMinutes: mins }];
  }
  const partCount = Math.ceil(mins / 11);
  const perPart = +(mins / partCount).toFixed(1);
  return Array.from({ length: partCount }, (_, idx) => ({
    partNumber: idx + 1,
    title: `Part ${idx + 1}`,
    targetMinutes: perPart
  }));
}

export function getLanguageInstruction(videoLang, customLanguage = '') {
  const info = resolveVideoLanguageInfo(videoLang, 'Male', customLanguage);
  return `Write all Narration, In-Scene Dialogue, Subtitles, Story Explanations, and YouTube SEO Kit (Title, Description, Tags) strictly in ${info.geminiName}. However, ALL Text-to-Image (imagePrompt, referenceImagePrompt, thumbnailPrompt) and Image-to-Video (i2vPrompt) prompts MUST ALWAYS be written in crisp, copy-ready professional English.`;
}

export async function generateStage1Concept(project, uiLang, signal) {
  const rulebook = GENRE_RULEBOOKS[project.genre] || GENRE_RULEBOOKS['Hollywood Sci-Fi'];
  const prompt = `Create Stage 1 (Project Understanding & Story Concept) for a ${project.durationMinutes}-minute ${project.genre} film.
Target Aspect Ratio: ${project.aspectRatio}
Target Video Platform: ${project.targetPlatform}
Visual Mode: ${rulebook.visualMode}
Seed Idea / Topic: ${project.seedTopic || project.title || 'Original cinematic epic'}
${getLanguageInstruction(uiLang)}

Return strict JSON with keys:
{
  "title": "string",
  "logline": "string",
  "openingHook": "string",
  "centralConflict": "string",
  "emotionalCore": "string",
  "cinematicDirection": "string"
}`;

  return callGeminiJson({ prompt, signal });
}

export async function generateStage2Architecture(project, uiLang, signal) {
  const parts = computeMovieParts(project.durationMinutes);
  const prompt = `Create Stage 2 (Full Story Architecture) for:
Title: ${project.stage1?.title || project.title}
Genre: ${project.genre}
Duration: ${project.durationMinutes} minutes split into ${parts.length} Part(s).
Logline: ${project.stage1?.logline}
Central Conflict: ${project.stage1?.centralConflict}
${getLanguageInstruction(uiLang)}

STRICT 13-POINT CORE STORY DEVELOPMENT & CAUSE-AND-EFFECT RULES:
Build the narrative cleanly through these 13 mandatory story beats:
1. Strong opening hook
2. Main character introduction
3. Main objective
4. Central mystery or conflict
5. Emotional connection
6. Rising tension
7. Obstacles and danger
8. Character development
9. Unexpected twists
10. Major revelation
11. Climax
12. Emotional resolution
13. Memorable ending

MANDATORY LOGIC CONSTRAINTS:
- Every major event must follow strict cause-and-effect logic: connect directly to earlier setups or meaningfully influence later events.
- Strictly avoid random twists, unnecessary characters, repetitive scenes, and unexplained story developments.

Return strict JSON:
{
  "premise": "string",
  "thirteenPointBeatSheet": [
    { "beatNumber": 1, "beatName": "Strong opening hook", "storyEvent": "string", "causeAndEffectLink": "string" }
  ],
  "characterArcs": ["string"],
  "twists": ["string"],
  "climax": "string",
  "resolution": "string",
  "acts": [
    {
      "partNumber": 1,
      "title": "string",
      "summary": "string",
      "endingHook": "string"
    }
  ]
}`;
  return callGeminiJson({ prompt, signal });
}

export async function generateStage3Bible(project, uiLang, signal) {
  const rulebook = GENRE_RULEBOOKS[project.genre] || GENRE_RULEBOOKS['Hollywood Sci-Fi'];
  const prompt = `Create Stage 3 (Character, Creature & World Bible) for "${project.stage1?.title || project.title}" (${project.genre}).
Story Premise: ${project.stage2?.premise}
Genre Rulebook: ${rulebook.lightingPromptRule} ${rulebook.framingPromptRule}
${getLanguageInstruction(uiLang)}

IMPORTANT: All "referenceImagePrompt", "fixedCostumeBlock", "facialStructure", and "exactOutfit" fields MUST be in detailed English so they can be injected verbatim into downstream image/video prompts for strict Facial & Identity Lock.
- Character Turnaround Rule: Every "referenceImagePrompt" MUST be a 16:9 5-View Turnaround Character Reference Sheet (Front, Back, Left Profile, Right Profile, Extreme Close-Up) on a neutral studio/slate backdrop with zero text.
- Define a concise 2-line "fixedCostumeBlock" (costume, armor, primary weapon silhouette) per character.

Return strict JSON:
{
  "characters": [
    {
      "id": "CHAR_01",
      "name": "string",
      "age": "string",
      "facialStructure": "exact English description of face, eyes, eyebrows, nose, jawline, hair",
      "bodyProportions": "string",
      "exactOutfit": "exact English description of outfit, jewelry, props",
      "fixedCostumeBlock": "2-line immutable English costume & primary weapon silhouette block",
      "personality": "string",
      "voiceStyle": "string",
      "referenceImagePrompt": "16:9 5-View Turnaround (Front, Back, Left, Right, Close-Up) English T2I character sheet prompt"
    }
  ],
  "creatures": [
    {
      "id": "CREATURE_01",
      "name": "string",
      "anatomy": "exact English description",
      "referenceImagePrompt": "English T2I prompt"
    }
  ],
  "worlds": [
    {
      "id": "WORLD_01",
      "name": "string",
      "atmosphere": "string",
      "architectureAndProps": "exact English description",
      "referenceImagePrompt": "English T2I establishing environment prompt"
    }
  ]
}`;
  return callGeminiJson({ prompt, signal });
}

export async function generateStage4AudioBeats(project, partNumber, uiLang, signal) {
  const act = project.stage2?.acts?.find((a) => a.partNumber === partNumber) || {
    partNumber,
    title: `Part ${partNumber}`,
    summary: project.stage2?.premise || ''
  };

  const targetBeats = Math.max(4, Math.min(12, Math.round((project.durationMinutes <= 6 ? project.durationMinutes : 10) * 1.2)));
  const langObj = resolveVideoLanguageInfo(uiLang, project.voiceGender, project.customLanguage);

  const prompt = `Create Stage 4 (Audio-First Narration, Dialogue & Beat Timing) for ${act.title}.
Summary: ${act.summary}
Characters: ${(project.stage3?.characters || []).map((c) => `${c.id} (${c.name})`).join(', ')}
${getLanguageInstruction(uiLang)}

Generate ${targetBeats} sequential narrative audio beats. Each beat will be spoken/voiced BEFORE video clips are generated, and its exact audio duration will determine how many video clips are needed.

STRICT NARRATION + CHARACTER DIALOGUE MIX RULE:
- Do NOT write only flat narrator monologue! Blend dramatic "Narrator" beats with emotional in-scene Character Dialogue beats (e.g. speaker: "CHAR_01", "CHAR_02") so the film feels like real cinema.
- Also include a "voiceStyle" note per beat so TTS voices can be differentiated per speaker.

Return strict JSON:
{
  "partNumber": ${partNumber},
  "beats": [
    {
      "beatId": "BEAT_P${partNumber}_01",
      "speaker": "Narrator or CHAR_01",
      "narrationText": "Exact spoken narration or dialogue in ${langObj.geminiName}",
      "bgmCue": "e.g. Deep atmospheric synth drone / Bansuri flute solo",
      "sfxCue": "e.g. Distant thunder, temple bells, airlock hiss",
      "estimatedSeconds": 15
    }
  ]
}`;
  return callGeminiJson({ prompt, signal });
}

export function buildBibleLockContext(stage3) {
  if (!stage3) return '';
  const chars = (stage3.characters || [])
    .map((c) => `[${c.id} ${c.name}: Face=${c.facialStructure}; Outfit=${c.exactOutfit}]`)
    .join(' ');
  const worlds = (stage3.worlds || [])
    .map((w) => `[${w.id} ${w.name}: ${w.architectureAndProps}]`)
    .join(' ');
  return `LOCKED IDENTITY & WORLD ANCHORS: ${chars} ${worlds}`.trim();
}

export async function generateBatchedScenes({
  project,
  partNumber,
  beats,
  uiLang,
  signal,
  onBatchProgress,
  onRetry,
  existingScenes = [],
  existingContinuity = null
}) {
  const clipSlots = [];
  for (const beat of beats) {
    const clipCount = Math.max(1, beat.requiredClips || Math.ceil((beat.measuredDuration || beat.estimatedSeconds || 8) / 7.5));
    for (let c = 0; c < clipCount; c++) {
      clipSlots.push({
        beatId: beat.beatId,
        clipIndexInBeat: c + 1,
        totalClipsInBeat: clipCount,
        narrationSummary: beat.narrationText,
        bgmCue: beat.bgmCue,
        sfxCue: beat.sfxCue,
        targetClipSeconds: +((beat.measuredDuration || beat.estimatedSeconds || 8) / clipCount).toFixed(1)
      });
    }
  }

  const BATCH_SIZE = 6;
  const allScenes = [...existingScenes];
  let continuityState = existingContinuity || {
    characterInjuriesOrCondition: 'Uninjured, initial state',
    activePropsAndObjects: [],
    timeOfDay: 'Opening hour',
    weather: 'Clear / Atmospheric',
    lighting: 'Base genre lighting',
    unresolvedMysteries: []
  };
  let previousExitState =
    allScenes.length > 0 ? allScenes[allScenes.length - 1].plannedExitState : 'Opening establishing frame of the film.';

  const startIndex = allScenes.length;
  const director = buildCinemaDirectorDirective(project.cinemaDefaults, project.genre);
  const bibleLock = buildBibleLockContext(project.stage3);

  for (let i = startIndex; i < clipSlots.length; i += BATCH_SIZE) {
    if (signal?.aborted) {
      throw new DOMException('Paused by user', 'AbortError');
    }

    const slice = clipSlots.slice(i, i + BATCH_SIZE);
    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(clipSlots.length / BATCH_SIZE);

    onBatchProgress?.({
      batchNum,
      totalBatches,
      completedScenes: allScenes.length,
      totalScenes: clipSlots.length
    });

    const prompt = `Generate Cinematic Scenes, English T2I Image Prompts, and 9-Point Rule English I2V Prompts for Part ${partNumber}, Batch ${batchNum}/${totalBatches}.

PROJECT: ${project.stage1?.title || project.title} (${project.genre}, ${project.aspectRatio}, Platform: ${project.targetPlatform})
${bibleLock}

CINEMA DIRECTOR DEFAULTS:
- Camera Movement: ${director.camera}
- Lens/Format: ${director.lens}
- Motion Intensity: ${director.motionLabel}
- Lighting Rulebook: ${director.lightingRule}
- Framing Rulebook: ${director.framingRule}
- Avoid: ${director.negativeAvoid}

PREVIOUS SCENE EXIT STATE: ${previousExitState}
CURRENT CONTINUITY STATE JSON: ${JSON.stringify(continuityState)}

AUDIO-SYNCED CLIP SLOTS TO GENERATE (${slice.length} scenes):
${slice
  .map(
    (s, idx) =>
      `Scene ${i + idx + 1} (Beat ${s.beatId}, Clip ${s.clipIndexInBeat}/${s.totalClipsInBeat}, ~${s.targetClipSeconds}s): Context="${s.narrationSummary}" | BGM="${s.bgmCue}" | SFX="${s.sfxCue}"`
  )
  .join('\n')}

STRICT RULES:
1. ${getLanguageInstruction(uiLang)}
2. STRICT SEPARATION RULE: NEVER put spoken narrator voice-over or dialogue text inside "imagePrompt" or "i2vPrompt".
3. MANDATORY 9-POINT I2V RULE: Every "i2vPrompt" MUST clearly specify: (1) Starting frame, (2) Subject starting position, (3) Facing direction, (4) Single primary action ONLY (never mix unrelated actions), (5) Movement direction, (6) Higgsfield virtual camera rig (Crash Zoom, Snorricam Body-Mount, Dolly Zoom, FPV Drone Dive, 360 Bullet-Time Orbit, Crane Rise, Slow Push-In, Handheld Tension, or Anamorphic Rack Focus) & cinema lens (24mm IMAX, 35mm Anamorphic, 85mm Portrait, or 100mm Macro), (7) Environmental movement, (8) Ending frame, (9) Continuity link.
4. Inject locked character facialStructure and 2-line fixedCostumeBlock/exactOutfit into every prompt where that character appears.
5. DYNAMIC MULTI-SHOT & MULTI-ANGLE BLUEPRINT: Break each dramatic beat into varied shots & camera angles (Wide Establishing 24mm Crane -> Medium Tracking 35mm -> Over-The-Shoulder 50mm Rack Focus -> Hero Close-Up 85mm Push-In / 360 Orbit -> Pull-Back Exit). NEVER repeat the same camera angle or rig in two consecutive clips!
6. ANTICIPATION POSE & EXACT EXISTING WEAPONS: Start-Frame imagePrompts depict the 1-second-before-impact Anticipation Pose; I2V prompts MUST start with "Exact visual continuity from the provided starting image..." and refer to "the exact existing weapons already in their hands" (never swap weapon types mid-clip). For T2V without a start image, use Quick Anchor: [Name + Age + 1 Visual Identifier + Mood/State Change].
7. POLICY-SAFE ACTION SUBSTITUTES & TRANSFORMATION PAIRS: NEVER use blocked words (blood, bleeding, gore, kill, stab, decapitation, punch); use armor-plate sparks, golden/plasma shockwaves, collapsing debris, and ember bursts. For transformations/revelations, provide Start/End Frame pairs (X.1a -> X.1b) via "endFrameImagePrompt".
8. DIEGETIC SFX-ONLY & NATURAL EYE-LINE: Video prompts must specify Diegetic Foley & SFX ONLY ("NO background music, NO musical score") and natural eye-line ("zero characters look directly at the camera").
9. HOOK PACING: Full Movies (16:9) use an intense 0:00–0:20 Hook-First opening + episodic cliffhanger ending; Shorts (9:16) use a crisp 0:00–0:03 scroll-stopping hook.

Return strict JSON:
{
  "scenes": [
    {
      "sceneNumber": ${i + 1},
      "beatId": "string",
      "durationSeconds": 7.5,
      "locationId": "WORLD_01",
      "activeCharacters": ["CHAR_01"],
      "bengaliExplanation": "Creative explanation of visual action, mood, and emotion",
      "cameraMovement": "${director.camera}",
      "lensFormat": "${director.lens}",
      "lightingNote": "string",
      "transition": "Cut / Match Cut / Dissolve",
      "imagePrompt": "Copy-ready English T2I prompt including locked character traits, genre lighting, lens, and composition",
      "i2vPrompt": "Copy-ready English 9-Point Image-to-Video prompt with single primary action",
      "plannedExitState": "Exact visual state and position at the last frame of this clip"
    }
  ],
  "updatedContinuityState": {
    "characterInjuriesOrCondition": "string",
    "activePropsAndObjects": ["string"],
    "timeOfDay": "string",
    "weather": "string",
    "lighting": "string",
    "unresolvedMysteries": ["string"]
  }
}`;

    const result = await callGeminiJson({ prompt, signal, onRetry });
    const batchScenes = Array.isArray(result?.scenes) ? result.scenes : [];
    for (let j = 0; j < batchScenes.length; j++) {
      const sc = batchScenes[j];
      const slot = slice[j];
      allScenes.push({
        ...sc,
        sceneNumber: i + j + 1,
        partNumber,
        beatId: sc.beatId || slot?.beatId,
        bgmCue: slot?.bgmCue || '',
        sfxCue: slot?.sfxCue || '',
        durationSeconds: sc.durationSeconds || slot?.targetClipSeconds || 7.5
      });
    }

    if (result?.updatedContinuityState) {
      continuityState = result.updatedContinuityState;
    }
    if (allScenes.length > 0) {
      previousExitState = allScenes[allScenes.length - 1].plannedExitState || previousExitState;
    }
  }

  return { scenes: allScenes, continuityState };
}

export async function generateStage8SeoAndPlan(project, uiLang, signal) {
  const prompt = `Create Stage 8 (YouTube Packaging & SEO Kit + Part-by-Part Editing Plan) for:
Title: ${project.stage1?.title || project.title}
Genre: ${project.genre}
Duration: ${project.durationMinutes} minutes
Logline: ${project.stage1?.logline}
Acts: ${JSON.stringify(project.stage2?.acts || [])}
${getLanguageInstruction(uiLang)}

Return strict JSON:
{
  "titleOptions": ["3 high-CTR YouTube titles"],
  "description": "Full SEO YouTube description with chapter timestamps",
  "tags": ["15 relevant YouTube tags"],
  "thumbnailPrompt": "Detailed English T2I prompt for a viral high-CTR cinema thumbnail (no text clutter, dramatic lighting)",
  "editingPlan": ["Part-by-part assembly & pacing notes"],
  "qcChecklist": ["Final quality control checks"]
}`;
  return callGeminiJson({ prompt, signal });
}

export async function reviseSingleScene({ project, scene, issueDescription, uiLang, signal }) {
  const bibleLock = buildBibleLockContext(project.stage3);
  const director = buildCinemaDirectorDirective(project.cinemaDefaults, project.genre);

  const prompt = `Revise ONLY Scene #${scene.sceneNumber} to fix this issue: "${issueDescription}".
Keep all locked Character/World Bible traits and continuity intact, and simplify the primary action to prevent morphing or face drift.

${bibleLock}
Genre Lighting: ${director.lightingRule}
Original Scene: ${JSON.stringify(scene)}
${getLanguageInstruction(uiLang)}

Return strict JSON for the single revised scene:
{
  "sceneNumber": ${scene.sceneNumber},
  "bengaliExplanation": "string",
  "cameraMovement": "string",
  "lensFormat": "string",
  "lightingNote": "string",
  "imagePrompt": "English T2I prompt",
  "i2vPrompt": "Simplified 9-Point English I2V prompt with single clear action",
  "plannedExitState": "string"
}`;
  return callGeminiJson({ prompt, signal });
}

export function validateScenePromptQC(scene, project) {
  const warnings = [];
  const i2v = (scene.i2vPrompt || '').toLowerCase();
  const img = (scene.imagePrompt || '').toLowerCase();

  if (
    /\b(narrator says|voiceover|voice-over|speaks the line|narration:)\b/i.test(scene.i2vPrompt || '') ||
    /["“].{15,}["”]/.test(scene.i2vPrompt || '')
  ) {
    warnings.push('Narrator speech or dialogue quote detected inside video prompt (Strict Separation Rule violation).');
  }

  const activeIds = scene.activeCharacters || [];
  const chars = project?.stage3?.characters || [];
  for (const cid of activeIds) {
    const ch = chars.find((c) => c.id === cid);
    if (ch && ch.name) {
      const outfitWord = (ch.exactOutfit || '').split(/\s+/).find((w) => w.length > 4)?.toLowerCase();
      if (outfitWord && !i2v.includes(outfitWord) && !img.includes(outfitWord)) {
        warnings.push(`Locked outfit anchor for ${ch.id} (${ch.name}) may be missing from prompt.`);
      }
    }
  }

  const actionConnectors = (i2v.match(/\b(and then|while also|simultaneously|afterwards|meanwhile)\b/g) || []).length;
  if (actionConnectors >= 2) {
    warnings.push('Multiple chained actions detected in one clip; simplify to 1 primary action per 9-Point Rule.');
  }

  if (!scene.plannedExitState || scene.plannedExitState.trim().length < 8) {
    warnings.push('Missing detailed plannedExitState for Scene N+1 continuity.');
  }

  if (/\b(blood|bleeding|gore|kill|killing|stab|decapitation|mutilation)\b/i.test(`${i2v} ${img}`)) {
    warnings.push('Policy-risk violence word detected (blood/gore/kill/stab); replace with sparks, shockwaves, or debris.');
  }

  if (/\b(background music|musical score|epic soundtrack)\b/i.test(i2v) && !/no background music/i.test(i2v)) {
    warnings.push('Background music cue inside video prompt; keep video prompts Diegetic SFX-only.');
  }

  return warnings;
}
