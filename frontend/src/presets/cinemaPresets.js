/**
 * Higgsfield-style Camera Rigs, Lenses, Motion Intensity,
 * and Auto-Injected Genre Cinematography & Lighting Rulebooks.
 */

export const CAMERA_MOVEMENTS = [
  'Static Tripod',
  'Slow Push-In (Dolly)',
  'Pull-Back Reveal (Dolly Out)',
  'Crane / Jib Rise',
  'Crane Descent',
  'FPV Drone Dive',
  '360 Bullet-Time Orbit',
  'Smooth Steadicam Tracking',
  'Handheld Documentary Tension',
  'Whip Pan',
  'Dutch Tilt',
  'Snorricam Body-Mount',
  'Anamorphic Rack Focus'
];

export const LENS_FORMATS = [
  'IMAX 70mm Wide (24mm)',
  'Anamorphic Widescreen (35mm/50mm, oval bokeh)',
  'Telephoto Portrait (85mm f/1.4, shallow DOF)',
  'Extreme Macro (100mm)'
];

export const VIDEO_PLATFORMS = [
  { id: 'google-flow-ai', label: 'Google Flow AI (Default)' },
  { id: 'veo', label: 'Google Veo' },
  { id: 'kling', label: 'Kling AI' },
  { id: 'runway', label: 'Runway Gen-3 / Gen-4' },
  { id: 'seedance', label: 'Seedance' }
];

export const MYTHOLOGY_VISUAL_STYLES = [
  {
    id: '3D Stylized Epic',
    label: '3D Stylized Epic (Legend of Hanuman / Arcane)',
    promptTag: 'stylized 3D epic feature animation with subsurface scattering, Unreal Engine 5 quality'
  },
  {
    id: 'Live-Action Epic',
    label: 'Live-Action Epic (Baahubali / Kalki 2898 AD)',
    promptTag: 'hyper-realistic live-action Indian epic cinema, 24fps film grain, real skin texture'
  },
  {
    id: 'Ghibli 2D Anime',
    label: 'Studio Ghibli 2D Hand-Painted Anime',
    promptTag: 'hand-painted Studio Ghibli inspired 2D anime, lush watercolor backgrounds, warm cel shading'
  },
  {
    id: 'Dark UE5 Fantasy',
    label: 'Dark UE5 Photorealistic Fantasy',
    promptTag: 'dark Unreal Engine 5 photorealistic fantasy, dramatic chiaroscuro rim lighting, atmospheric mist'
  }
];

export const POLICY_SAFE_ACTION_RULE =
  'NEVER use blocked violence words (blood, bleeding, gore, kill, stab, decapitation, mutilation). Depict intense combat safely using energy/tracer fire, armor-plate sparks, golden/plasma shockwaves, collapsing debris, and ember bursts.';

export const POSITIVE_ONLY_PROMPT_RULE =
  'Describe ONLY what IS visible in frame. Never name unwanted objects or marks even negatively (avoid "NO crown", "NO second body", "NO Shiva stripes").';

export const CONTINUITY_LOCK_RULES = [
  'Image-First Role Lock: Generate 0-credit still FIRST -> visual QC (face, tilak, role, count) -> clean sparkle with delogo -> lock first_frame I2V.',
  'Location Continuity Lock: Extract a clean establishing frame from the first clip of a setting and pass it as reference_images slot 3 on follow-up shots.',
  'Post-Transformation State Lock: Create CHAR_XXB variant sheets after any disguise or sacrifice so later shots never revert to an old body/outfit.',
  'Fast 1080p Patch-Splice: Fix 1-3 clips -> pack tiny patch_clips_720p.mp4 -> Kaggle Real-ESRGAN (~3.5m) -> frame-accurate splice into existing 1080p master.'
];

export const MYTHOLOGY_VIRAL_PLAYBOOK = {
  targetDurationMovie: '18–26 min (3 × 6–8 min Parts stitched losslessly)',
  hookFullMovie: '0:00–0:25 — Forbidden "WHY?" paradox, In-Media-Res curse/battle shock, or Arrogant villain challenge',
  hookShorts: '0:00–0:03 — Immediate visual shock + 1 crisp mystery question (strictly 9:16)',
  cuttingSpeed: 'Battle/Thriller: 2–3s per cut | Story/Emotion: 3–5s per cut (never repeat same angle twice)',
  voDialogueRatio: 'Mystery/Epic: 85% Narrator (Charon) : 15% Flow Lip-Sync Dialogue | Ego-Clash Drama: 65:35',
  silenceDropRule: 'Insert 0.4–0.6s near-silence drop right before twists, curses, or divine reveals, then hit shankh/drum/impact SFX',
  twistPlacement: 'Place main twist/reversal at 70%–82% of runtime (tease in opening 20s, pay off at ~73–80%)',
  thumbnailFormula: '2-character conflict or scale shock, dark storm/fire vs glowing gold deity, SHORT MOVIE + 4K badges, 2–4 word metallic gold title',
  endingFormula: 'Emotional resolution + Sanskrit shloka OR next-episode teaser ("Coming Soon") + comment/subscribe CTA'
};

export const GENRE_RULEBOOKS = {
  'Hindu Mythology': {
    id: 'Hindu Mythology',
    label: 'Hindu Mythology',
    visualMode: 'Photorealistic Epic Cinema',
    defaultCamera: 'Crane / Jib Rise',
    defaultLens: 'IMAX 70mm Wide (24mm)',
    defaultMotion: 5,
    lightingPromptRule:
      'Volumetric golden god-rays piercing temple incense mist, flickering diya oil-lamp and sacred firelight practicals, celestial bioluminescent divine aura, crisp golden/amber rim lighting on crowns, jewelry, and astras.',
    framingPromptRule:
      'Low-angle heroic framing, majestic slow crane or dolly reveals, symmetrical sacred ancient stone architecture, culturally accurate traditional attire, sacred tilak, and STRICT Facial Identity Lock (never alter or morph character faces).',
    negativeAvoid: 'modern clothing, plastic skin, distorted hands, altered facial structure'
  },
  'Hollywood Sci-Fi': {
    id: 'Hollywood Sci-Fi',
    label: 'Hollywood Sci-Fi',
    visualMode: 'Photorealistic Blockbuster Sci-Fi',
    defaultCamera: 'Anamorphic Rack Focus',
    defaultLens: 'Anamorphic Widescreen (35mm/50mm, oval bokeh)',
    defaultMotion: 6,
    lightingPromptRule:
      'Moody teal-and-amber or cold cyan and tungsten industrial rim lighting, volumetric spotlights cutting through fog and steam, realistic cockpit and HUD bounce light on faces, deep cinematic shadow falloff.',
    framingPromptRule:
      'Anamorphic widescreen framing with subtle horizontal lens flare, visor-to-megastructure rack focus, orbital establishing shots, subtle handheld zero-G survival tension, weathered brushed metal and grounded VFX.',
    negativeAvoid: 'plastic skin, oversaturated neon bloom, cartoon textures, morphing helmet'
  },
  'Epic Fantasy & Adventure': {
    id: 'Epic Fantasy & Adventure',
    label: 'Epic Fantasy & Adventure',
    visualMode: 'Photorealistic High Fantasy',
    defaultCamera: 'Smooth Steadicam Tracking',
    defaultLens: 'IMAX 70mm Wide (24mm)',
    defaultMotion: 6,
    lightingPromptRule:
      'Atmospheric overcast mist, warm torchlight and campfire practicals contrasting cool moonlight, rich emerald and bronze color grading, volumetric sunbeams through ancient canopies.',
    framingPromptRule:
      'Sweeping landscape establishing shots, dynamic steadicam combat or traversal tracking, intricate weathered armor and leather textures, natural film grain.',
    negativeAvoid: 'modern props, flat studio lighting, plastic textures'
  },
  'Emotional/Family Drama': {
    id: 'Emotional/Family Drama',
    label: 'Emotional/Family Drama',
    visualMode: 'Intimate Naturalistic Cinema',
    defaultCamera: 'Slow Push-In (Dolly)',
    defaultLens: 'Telephoto Portrait (85mm f/1.4, shallow DOF)',
    defaultMotion: 3,
    lightingPromptRule:
      'Soft natural window light, warm golden-hour practical lamps, gentle chiaroscuro falloff on expressive eyes, authentic skin tones.',
    framingPromptRule:
      'Intimate close-ups with shallow depth of field, subtle dolly push-in on emotional beats, eye-level empathetic framing, authentic lived-in environments.',
    negativeAvoid: 'harsh neon, exaggerated action, overly slick CGI look'
  },
  'Horror & Mystery Thriller': {
    id: 'Horror & Mystery Thriller',
    label: 'Horror & Mystery Thriller',
    visualMode: 'Atmospheric Dark Thriller',
    defaultCamera: 'Dutch Tilt',
    defaultLens: 'Anamorphic Widescreen (35mm/50mm, oval bokeh)',
    defaultMotion: 4,
    lightingPromptRule:
      'Low-key chiaroscuro lighting, deep impenetrable shadows, cold sodium-vapor or moonlight beams, flickering practical bulbs, eerie mist.',
    framingPromptRule:
      'Unsettling negative space, slow creeping push-ins, subtle Dutch tilt tension, obscured foreground silhouettes, grounded dread.',
    negativeAvoid: 'bright flat lighting, cheerful colors, cartoonish monsters'
  },
  'Historical/Documentary': {
    id: 'Historical/Documentary',
    label: 'Historical/Documentary',
    visualMode: 'Period-Accurate Cinematic Docudrama',
    defaultCamera: 'Handheld Documentary Tension',
    defaultLens: 'Anamorphic Widescreen (35mm/50mm, oval bokeh)',
    defaultMotion: 4,
    lightingPromptRule:
      'Authentic period-accurate natural daylight, candlelit or oil-lantern interiors, dusty sunbeams, muted archival-inspired film palette.',
    framingPromptRule:
      'Observational handheld realism mixed with stately architectural wide shots, historically accurate costumes and props, crisp tactile textures.',
    negativeAvoid: 'anachronistic modern objects, glossy sci-fi sheen'
  },
  '2D Stylized/Ghibli Animation': {
    id: '2D Stylized/Ghibli Animation',
    label: '2D Stylized/Ghibli Animation',
    visualMode: 'Hand-Painted 2D Anime Feature',
    defaultCamera: 'Crane / Jib Rise',
    defaultLens: 'IMAX 70mm Wide (24mm)',
    defaultMotion: 5,
    lightingPromptRule:
      'Luminous hand-painted watercolor sky gradients, warm dappled sunlight through lush foliage, soft cel-shaded character highlights, gentle atmospheric bloom.',
    framingPromptRule:
      'Painterly Ghibli-inspired background art, expressive 2D cel animation, gentle breeze in grass and hair, nostalgic cinematic composition.',
    negativeAvoid: 'photorealistic 3D skin, uncanny valley, harsh CGI'
  },
  '3D Animated Feature': {
    id: '3D Animated Feature',
    label: '3D Animated Feature',
    visualMode: 'High-End Stylized 3D Animation',
    defaultCamera: 'FPV Drone Dive',
    defaultLens: 'Anamorphic Widescreen (35mm/50mm, oval bokeh)',
    defaultMotion: 7,
    lightingPromptRule:
      'Rich global illumination, subsurface scattering on stylized characters, vibrant rim lighting, volumetric god-rays and playful specular highlights.',
    framingPromptRule:
      'Dynamic animated feature camera choreography, expressive silhouettes, tactile fabric and surface shaders, crisp depth of field.',
    negativeAvoid: 'uncanny photorealistic faces, flat unlit geometry'
  }
};

export function getMotionIntensityLabel(value) {
  const n = Number(value) || 5;
  if (n <= 3) return `Subtle (${n}/10)`;
  if (n <= 6) return `Cinematic (${n}/10)`;
  return `High-Action Dynamic (${n}/10)`;
}

export function buildCinemaDirectorDirective(directorSettings, genre) {
  const rulebook = GENRE_RULEBOOKS[genre] || GENRE_RULEBOOKS['Hollywood Sci-Fi'];
  const camera = directorSettings?.cameraMovement || rulebook.defaultCamera;
  const lens = directorSettings?.lensFormat || rulebook.defaultLens;
  const motion = directorSettings?.motionIntensity ?? rulebook.defaultMotion;

  return {
    camera,
    lens,
    motionLabel: getMotionIntensityLabel(motion),
    lightingRule: rulebook.lightingPromptRule,
    framingRule: rulebook.framingPromptRule,
    negativeAvoid: rulebook.negativeAvoid
  };
}
