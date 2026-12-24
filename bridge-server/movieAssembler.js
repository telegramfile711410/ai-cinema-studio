import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const COLOR_GRADE_FILTERS = {
  none: null,
  'teal-amber': 'eq=contrast=1.08:saturation=1.12,colorbalance=rs=-0.04:gs=0.0:bs=0.06:rh=0.05:gh=0.01:bh=-0.05',
  'golden-myth': 'eq=contrast=1.1:saturation=1.18,colorbalance=rs=0.06:gs=0.02:bs=-0.06:rh=0.08:gh=0.04:bh=-0.04',
  'noir-thriller': 'eq=contrast=1.22:brightness=-0.04:saturation=0.72',
  'ghibli-warm': 'eq=contrast=1.04:saturation=1.25:brightness=0.03'
};

export async function probeAudioDuration(audioPath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    audioPath
  ]);
  return parseFloat(stdout.trim()) || 0;
}

/**
 * Convert SRT timestamp (HH:MM:SS,mmm) to ASS timestamp (H:MM:SS.cc).
 */
function srtTimeToAss(srtTime) {
  const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(srtTime || '');
  if (!m) return '0:00:00.00';
  const h = Number(m[1]);
  const min = m[2];
  const sec = m[3];
  const cs = String(Math.floor(Number(m[4].slice(0, 3)) / 10)).padStart(2, '0');
  return `${h}:${min}:${sec}.${cs}`;
}

function srtTimeToSec(srtTime) {
  const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(srtTime || '');
  if (!m) return 0;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
}

/**
 * Convert .srt text into Hormozi-style Karaoke .ass subtitles with Nirmala UI Unicode support.
 */
export function convertSrtToKaraokeAss(srtText, { format = 'shorts' } = {}) {
  const isShorts = format === 'shorts';
  const playResX = isShorts ? 1080 : 1280;
  const playResY = isShorts ? 1920 : 720;
  const fontSize = isShorts ? 66 : 44;
  const marginV = isShorts ? 220 : 50;

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${playResX}
PlayResY: ${playResY}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Nirmala UI,${fontSize},&H0000D7FF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,4,2,2,40,40,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const blocks = String(srtText || '')
    .trim()
    .split(/\r?\n\r?\n+/);
  const events = [];

  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const timeLine = lines.find((l) => l.includes('-->'));
    if (!timeLine) continue;
    const [startRaw, endRaw] = timeLine.split('-->').map((s) => s.trim());
    const startSec = srtTimeToSec(startRaw);
    const endSec = srtTimeToSec(endRaw);
    const text = lines.slice(lines.indexOf(timeLine) + 1).join(' ');
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;

    const totalCs = Math.max(20, Math.round((endSec - startSec) * 100));
    const perWordCs = Math.max(5, Math.floor(totalCs / words.length));
    const karaokeText = words.map((w) => `{\\kf${perWordCs}}${w}`).join(' ');
    events.push(`Dialogue: 0,${srtTimeToAss(startRaw)},${srtTimeToAss(endRaw)},Default,,0,0,0,,${karaokeText}`);
  }

  return header + events.join('\n') + '\n';
}

/**
 * Synthesize a copyright-free cinematic ambient/percussion BGM track using FFmpeg lavfi.
 */
export async function generateAutoBgm({ outBgmPath, durationSec = 30, style = 'epic_drums' }) {
  const dur = Math.max(5, Number(durationSec) || 30);
  if (style === 'epic_myth' || style === 'epic_drums') {
    const scoreExpr = [
      '0.35*sin(2*PI*73.42*t)*(0.6+0.4*sin(2*PI*0.08*t))',
      '0.22*sin(2*PI*110.00*t)*(0.5+0.5*cos(2*PI*0.11*t))',
      '0.14*sin(2*PI*146.83*t)*(0.5+0.5*sin(2*PI*0.05*t))',
      '0.08*sin(2*PI*220.00*t)*max(0\\,sin(2*PI*0.125*t))',
      '0.45*sin(2*PI*55*t)*exp(-4.5*mod(t\\,2.0))'
    ].join('+');
    await execFileAsync('ffmpeg', [
      '-y',
      '-f', 'lavfi',
      '-i', `aevalsrc=${scoreExpr}:s=48000:d=${dur.toFixed(2)}`,
      '-af', `lowpass=f=1800,aecho=0.8:0.9:60:0.35,afade=t=in:st=0:d=1.5,afade=t=out:st=${Math.max(0, dur - 2.5).toFixed(2)}:d=2.5`,
      '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '192k',
      outBgmPath
    ]);
    return outBgmPath;
  }
  let filter = 'sine=frequency=55:duration=' + dur + ',tremolo=f=2.2:d=0.75,lowpass=f=180';
  if (style === 'mystic_drone') {
    filter = `sine=frequency=110:duration=${dur},tremolo=f=0.4:d=0.4,aecho=0.8:0.88:60:0.4`;
  } else if (style === 'scifi_pulse') {
    filter = `sine=frequency=73.4:duration=${dur},tremolo=f=3.5:d=0.8,lowpass=f=240`;
  }
  await execFileAsync('ffmpeg', ['-y', '-f', 'lavfi', '-i', filter, '-c:a', 'aac', '-b:a', '128k', outBgmPath]);
  return outBgmPath;
}

export async function imageToKenBurnsClip({ imagePath, outClipPath, durationSeconds = 7.5, width = 1280, height = 720 }) {
  const frames = Math.max(25, Math.round(durationSeconds * 25));
  await execFileAsync('ffmpeg', [
    '-y',
    '-loop',
    '1',
    '-i',
    imagePath,
    '-vf',
    `scale=1920:-2,zoompan=z='min(zoom+0.0012,1.18)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${width}x${height},fps=25`,
    '-t',
    String(durationSeconds),
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    outClipPath
  ]);
  return outClipPath;
}

export async function assemblePart({
  projectDir,
  partNumber,
  clipPaths,
  narrationAudioPaths = [],
  shotAudioPaths = [],
  shotSpeeds = [],
  muteFlowOnNarration = true,
  xfadeDuration = 0,
  theatricalVoice = false,
  bgmPath = null,
  autoBgm = 'none',
  srtPath = null,
  burnSubtitles = false,
  karaokeCaptions = true,
  colorGrade = 'none',
  format = 'movie',
  videoLanguage = 'bn',
  removeWatermark = false,
  normalizeLoudness = true,
  logger = console.log
}) {
  const outputDir = path.join(projectDir, 'output');
  fs.mkdirSync(outputDir, { recursive: true });

  const validClips = clipPaths.filter((p) => p && fs.existsSync(p));
  if (validClips.length === 0) {
    throw new Error(`No video clips found for Part ${partNumber}`);
  }

  // Hybrid Engine Guard (Flow + Wan 2.1): probe resolutions & audio streams so mixed-engine concat never fails
  const targetW = format === 'shorts' ? 1080 : 1280;
  const targetH = format === 'shorts' ? 1920 : 720;
  const clipMeta = await Promise.all(
    validClips.map(async (p) => {
      try {
        const { stdout } = await execFileAsync('ffprobe', [
          '-v',
          'error',
          '-show_entries',
          'stream=codec_type,width,height',
          '-of',
          'json',
          p
        ]);
        const streams = JSON.parse(stdout || '{}').streams || [];
        const v = streams.find((s) => s.codec_type === 'video') || {};
        const a = streams.find((s) => s.codec_type === 'audio');
        return { path: p, width: v.width || 0, height: v.height || 0, hasAudio: Boolean(a) };
      } catch {
        return { path: p, width: 0, height: 0, hasAudio: false };
      }
    })
  );

  const needsNormalize = clipMeta.some(
    (m) => m.width !== clipMeta[0].width || m.height !== clipMeta[0].height || m.hasAudio !== clipMeta[0].hasAudio
  );

  let clipsForConcat = validClips;
  if (needsNormalize) {
    logger(`Part ${partNumber}: mixed Flow/Wan clip specs detected — normalizing to ${targetW}x${targetH} 24fps...`);
    clipsForConcat = [];
    for (let i = 0; i < clipMeta.length; i++) {
      const m = clipMeta[i];
      const normPath = path.join(outputDir, `part_${partNumber}_norm_${String(i + 1).padStart(3, '0')}.mp4`);
      const vf = `scale=${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=24,format=yuv420p`;
      const normArgs = m.hasAudio
        ? ['-y', '-i', m.path, '-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-ar', '48000', '-ac', '2', normPath]
        : ['-y', '-i', m.path, '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-vf', vf, '-shortest', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', '-ar', '48000', '-ac', '2', normPath];
      await execFileAsync('ffmpeg', normArgs);
      clipsForConcat.push(normPath);
    }
  }

  // Edit-time per-shot speed / slow-motion (e.g. 0.75 slow-mo for epic reveals, 1.25 for fast pacing)
  if (Array.isArray(shotSpeeds) && shotSpeeds.some((s) => Number(s) > 0 && Math.abs(Number(s) - 1) > 0.01)) {
    const retimed = [];
    for (let i = 0; i < clipsForConcat.length; i++) {
      const spd = Number(shotSpeeds[i]) || 1;
      if (Math.abs(spd - 1) <= 0.01) {
        retimed.push(clipsForConcat[i]);
        continue;
      }
      const clampedSpd = Math.max(0.5, Math.min(2.0, spd));
      const spdPath = path.join(outputDir, `part_${partNumber}_spd_${String(i + 1).padStart(3, '0')}.mp4`);
      await execFileAsync('ffmpeg', [
        '-y',
        '-i', clipsForConcat[i],
        '-vf', `setpts=PTS/${clampedSpd},fps=24`,
        '-af', `atempo=${clampedSpd}`,
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20',
        '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '192k',
        spdPath
      ]);
      retimed.push(spdPath);
    }
    clipsForConcat = retimed;
    logger(`Part ${partNumber}: applied edit-time speed/slow-motion adjustments.`);
  }

  if (Array.isArray(shotAudioPaths) && shotAudioPaths.length > 0) {
    const syncedClips = [];
    for (let i = 0; i < clipsForConcat.length; i++) {
      const clipPath = clipsForConcat[i];
      const overrideAudio = shotAudioPaths[i];
      const syncedPath = path.join(outputDir, `part_${partNumber}_synced_${String(i + 1).padStart(3, '0')}.mp4`);
      if (overrideAudio && fs.existsSync(overrideAudio)) {
        const bgGain = muteFlowOnNarration ? 0 : 0.14;
        const narrFx = theatricalVoice
          ? `[0:a]volume=${bgGain}[sfx];[1:a]bass=g=5:f=120,treble=g=2.5:f=4000,aecho=0.8:0.88:35:0.16,acompressor=threshold=-16dB:ratio=3:attack=10:release=120,adelay=350|350,volume=1.05,apad[narr];[sfx][narr]amix=inputs=2:duration=first:dropout_transition=2[aout]`
          : `[0:a]volume=${bgGain}[sfx];[1:a]apad[narr];[sfx][narr]amix=inputs=2:duration=first:dropout_transition=2[aout]`;
        await execFileAsync('ffmpeg', [
          '-y',
          '-i', clipPath,
          '-i', overrideAudio,
          '-filter_complex', narrFx,
          '-map', '0:v:0',
          '-map', '[aout]',
          '-c:v', 'copy',
          '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '192k',
          '-shortest',
          syncedPath
        ]);
      } else {
        const dialAf = theatricalVoice
          ? 'acompressor=threshold=-18dB:ratio=2.5:attack=10:release=120,bass=g=2:f=120,afade=t=in:st=0:d=0.06'
          : 'afade=t=in:st=0:d=0.06';
        await execFileAsync('ffmpeg', [
          '-y',
          '-i', clipPath,
          '-map', '0:v:0',
          '-map', '0:a:0?',
          '-c:v', 'copy',
          '-af', dialAf,
          '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '192k',
          syncedPath
        ]);
      }
      syncedClips.push(syncedPath);
    }
    clipsForConcat = syncedClips;
    logger(`Part ${partNumber}: applied per-shot hybrid audio sync (${syncedClips.length} shots).`);
  }

  const rawVideoPath = path.join(outputDir, `part_${partNumber}_video_raw.mp4`);
  const xfadeSec = Number(xfadeDuration) || 0;
  if (xfadeSec > 0 && clipsForConcat.length > 1) {
    const durs = await Promise.all(clipsForConcat.map((p) => probeAudioDuration(p).catch(() => 4)));
    const inputs = clipsForConcat.flatMap((p) => ['-i', p]);
    const vChain = [];
    const aChain = [];
    let cumOffset = Math.max(0.1, durs[0] - xfadeSec);
    let prevV = '[0:v]';
    let prevA = '[0:a]';
    for (let i = 1; i < clipsForConcat.length; i++) {
      const outV = i === clipsForConcat.length - 1 ? '[vxf]' : `[v${i}]`;
      const outA = i === clipsForConcat.length - 1 ? '[axf]' : `[a${i}]`;
      vChain.push(`${prevV}[${i}:v]xfade=transition=fade:duration=${xfadeSec}:offset=${cumOffset.toFixed(3)}${outV}`);
      aChain.push(`${prevA}[${i}:a]acrossfade=d=${xfadeSec}:c1=tri:c2=tri${outA}`);
      prevV = outV;
      prevA = outA;
      cumOffset += Math.max(0.1, durs[i] - xfadeSec);
    }
    await execFileAsync('ffmpeg', [
      '-y', ...inputs,
      '-filter_complex', [...vChain, ...aChain].join(';'),
      '-map', '[vxf]', '-map', '[axf]',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19',
      '-c:a', 'aac', '-ar', '48000', '-ac', '2', '-b:a', '192k',
      rawVideoPath
    ]);
    logger(`Part ${partNumber}: joined ${clipsForConcat.length} clips with ${xfadeSec}s xfade.`);
  } else {
    const concatTxt = path.join(outputDir, `part_${partNumber}_clips.txt`);
    fs.writeFileSync(
      concatTxt,
      clipsForConcat.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'),
      'utf-8'
    );
    await execFileAsync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', concatTxt, '-c', 'copy', rawVideoPath]);
    logger(`Part ${partNumber}: concatenated ${clipsForConcat.length} clips (low-RAM copy).`);
  }

  let mergedAudioPath = null;
  const validAudios = narrationAudioPaths.filter((p) => p && fs.existsSync(p));
  if (validAudios.length > 0) {
    const audioConcatTxt = path.join(outputDir, `part_${partNumber}_audio.txt`);
    fs.writeFileSync(
      audioConcatTxt,
      validAudios.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'),
      'utf-8'
    );
    mergedAudioPath = path.join(outputDir, `part_${partNumber}_narration.m4a`);
    await execFileAsync('ffmpeg', [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      audioConcatTxt,
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      mergedAudioPath
    ]);
  }

  let effectiveBgmPath = bgmPath && fs.existsSync(bgmPath) ? bgmPath : null;
  if (!effectiveBgmPath && autoBgm && autoBgm !== 'none') {
    const vidDur = await probeAudioDuration(rawVideoPath).catch(() => 30);
    effectiveBgmPath = path.join(outputDir, `part_${partNumber}_autobgm.m4a`);
    await generateAutoBgm({ outBgmPath: effectiveBgmPath, durationSec: vidDur, style: autoBgm });
    logger(`Generated Auto-BGM (${autoBgm}, ${vidDur.toFixed(1)}s)`);
  }

  const finalPartPath = path.join(outputDir, `part_${partNumber}_final.mp4`);
  const args = ['-y', '-i', rawVideoPath];

  if (mergedAudioPath) args.push('-i', mergedAudioPath);
  if (effectiveBgmPath) args.push('-i', effectiveBgmPath);

  const vfFilters = [];
  if (format === 'shorts') {
    vfFilters.push('scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1');
  }
  if (removeWatermark) {
    let dw = 1080;
    let dh = 1920;
    if (format !== 'shorts') {
      try {
        const { stdout: dimOut } = await execFileAsync('ffprobe', [
          '-v',
          'error',
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=width,height',
          '-of',
          'csv=s=x:p=0',
          rawVideoPath
        ]);
        const [pw, ph] = dimOut.trim().split('x').map(Number);
        if (pw > 200 && ph > 100) {
          dw = pw;
          dh = ph;
        }
      } catch {
        dw = 1280;
        dh = 720;
      }
    }
    const lw = Math.max(28, Math.round(dw * 0.055));
    const lh = Math.max(28, Math.round(dh * 0.095));
    const dx = Math.max(0, dw - lw - Math.round(dw * 0.068));
    const dy = Math.max(0, dh - lh - Math.round(dh * 0.12));
    vfFilters.push(`delogo=x=${dx}:y=${dy}:w=${lw}:h=${lh}`);
  }
  if (COLOR_GRADE_FILTERS[colorGrade]) {
    vfFilters.push(COLOR_GRADE_FILTERS[colorGrade]);
  }
  if (burnSubtitles && srtPath && fs.existsSync(srtPath)) {
    if (karaokeCaptions) {
      const srtText = fs.readFileSync(srtPath, 'utf-8');
      const assPath = path.join(outputDir, `part_${partNumber}_karaoke.ass`);
      fs.writeFileSync(assPath, convertSrtToKaraokeAss(srtText, { format }), 'utf-8');
      const escapedAss = path.resolve(assPath).replace(/\\/g, '/').replace(/:/g, '\\:');
      vfFilters.push(`ass='${escapedAss}'`);
    } else {
      const escapedSrt = path.resolve(srtPath).replace(/\\/g, '/').replace(/:/g, '\\:');
      const isIndic = ['bn', 'hi', 'ta', 'te', 'mr'].includes(String(videoLanguage || '').toLowerCase());
      if (format === 'shorts') {
        vfFilters.push(
          `subtitles='${escapedSrt}':force_style='Alignment=2,MarginV=120,Bold=1,Outline=2,FontName=Nirmala UI'`
        );
      } else if (isIndic) {
        vfFilters.push(`subtitles='${escapedSrt}':force_style='FontName=Nirmala UI,Outline=2'`);
      } else {
        vfFilters.push(`subtitles='${escapedSrt}'`);
      }
    }
  }

  if (vfFilters.length > 0) {
    args.push('-vf', vfFilters.join(','));
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21');
  } else {
    args.push('-c:v', 'copy');
  }

  const lufsFilter = normalizeLoudness ? ',loudnorm=I=-14:TP=-1.5:LRA=11' : '';
  if (mergedAudioPath && effectiveBgmPath) {
    args.push(
      '-filter_complex',
      `[1:a]volume=1.0,apad[narr];[2:a]volume=0.18[bgm];[narr][bgm]amix=inputs=2:duration=shortest:dropout_transition=2${lufsFilter}[aout]`,
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:a',
      'aac',
      '-shortest'
    );
  } else if (mergedAudioPath) {
    const afChain = normalizeLoudness ? 'loudnorm=I=-14:TP=-1.5:LRA=11,apad' : 'apad';
    args.push('-af', afChain);
    args.push('-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-shortest');
  } else if (effectiveBgmPath) {
    args.push(
      '-filter_complex',
      `[0:a]asplit=2[orig][sc];[1:a]volume=0.26[bgm];[bgm][sc]sidechaincompress=threshold=0.02:ratio=6:attack=40:release=350[bgmd];[orig][bgmd]amix=inputs=2:duration=first:dropout_transition=2${lufsFilter}[aout]`,
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:a',
      'aac',
      '-shortest'
    );
  }

  args.push(finalPartPath);
  await execFileAsync('ffmpeg', args);
  logger(`Part ${partNumber} rendered (grade: ${colorGrade}, autoBgm: ${autoBgm}) -> ${finalPartPath}`);
  return finalPartPath;
}

export async function mergeAllParts({ projectDir, partFiles, logger = console.log }) {
  const outputDir = path.join(projectDir, 'output');
  const listPath = path.join(outputDir, 'all_parts.txt');
  fs.writeFileSync(
    listPath,
    partFiles.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'),
    'utf-8'
  );
  const finalMoviePath = path.join(outputDir, 'movie_final.mp4');
  await execFileAsync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', finalMoviePath]);
  logger(`Lossless movie merge complete -> ${finalMoviePath}`);
  return finalMoviePath;
}

/**
 * Clean the Flow sparkle watermark proportionally from a still image or HD thumbnail.
 * Run this on first_frame stills BEFORE feeding them to Omni I2V to prevent double sparkles.
 */
export async function cleanWatermarkFromImage({ imagePath, outImagePath, width = null, height = null, logger = console.log }) {
  let dw = width;
  let dh = height;
  if (!dw || !dh) {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height', '-of', 'csv=s=x:p=0', imagePath
    ]);
    const [pw, ph] = stdout.trim().split('x').map(Number);
    dw = pw || 1280;
    dh = ph || 720;
  }
  const lw = Math.max(28, Math.round(dw * 0.055));
  const lh = Math.max(28, Math.round(dh * 0.095));
  const dx = Math.max(0, dw - lw - Math.round(dw * 0.068));
  const dy = Math.max(0, dh - lh - Math.round(dh * 0.12));
  await execFileAsync('ffmpeg', ['-y', '-v', 'error', '-i', imagePath, '-vf', `delogo=x=${dx}:y=${dy}:w=${lw}:h=${lh}`, '-q:v', '2', outImagePath]);
  logger(`Cleaned watermark (${dx},${dy} ${lw}x${lh}) -> ${outImagePath}`);
  return outImagePath;
}

/**
 * Extract a clean establishing location frame from an earlier clip to lock trees, bells,
 * architecture, and lighting across follow-up shots (attach as reference_images slot 3).
 */
export async function extractLocationRefFrame({ videoPath, timestampSec = 1, outImagePath, logger = console.log }) {
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error', '-ss', String(Math.max(0, Number(timestampSec) || 0)),
    '-i', videoPath, '-frames:v', '1', '-q:v', '2', outImagePath
  ]);
  logger(`Extracted location ref frame @ ${timestampSec}s -> ${outImagePath}`);
  return outImagePath;
}

/**
 * Pack 1–5 fixed CFR 24fps 720p clips into a single compact video-only patch file
 * for fast partial Kaggle Real-ESRGAN 1080p upscaling (~3 min instead of 36 min).
 */
export async function packPatchClips({ clipPaths, outPath, logger = console.log }) {
  const valid = (clipPaths || []).filter((p) => p && fs.existsSync(p));
  if (valid.length === 0) throw new Error('packPatchClips: no valid clipPaths provided.');
  const listPath = `${outPath}.txt`;
  fs.writeFileSync(listPath, valid.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'), 'utf-8');
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', listPath,
    '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-r', '24', '-pix_fmt', 'yuv420p',
    outPath
  ]);
  try { fs.unlinkSync(listPath); } catch { /* ignore */ }
  logger(`Packed ${valid.length} patch clip(s) -> ${outPath}`);
  return outPath;
}

/**
 * Frame-accurately splice upscaled patch segments into an existing 1080p master video
 * without re-upscaling the whole movie. Copies audio losslessly from audioSourcePath.
 * splices: Array<{ masterStartSec: number, masterEndSec: number, patchStartFrame: number, patchEndFrame: number }>
 */
export async function spliceMasterClips({
  masterVideoPath,
  patchVideoPath,
  audioSourcePath,
  splices = [],
  outPath,
  crf = 17,
  logger = console.log
}) {
  if (!Array.isArray(splices) || splices.length === 0) {
    throw new Error('spliceMasterClips: splices array cannot be empty.');
  }
  const ordered = [...splices].sort((a, b) => a.masterStartSec - b.masterStartSec);
  const filters = [];
  const labels = [];
  let cursor = 0;

  ordered.forEach((sp, idx) => {
    if (sp.masterStartSec > cursor + 0.001) {
      const mLabel = `[m${idx}]`;
      filters.push(`[0:v]trim=start=${cursor.toFixed(4)}:end=${sp.masterStartSec.toFixed(4)},setpts=PTS-STARTPTS${mLabel}`);
      labels.push(mLabel);
    }
    const pLabel = `[p${idx}]`;
    filters.push(`[1:v]trim=start_frame=${sp.patchStartFrame}:end_frame=${sp.patchEndFrame},setpts=PTS-STARTPTS${pLabel}`);
    labels.push(pLabel);
    cursor = sp.masterEndSec;
  });
  const tailLabel = '[mtail]';
  filters.push(`[0:v]trim=start=${cursor.toFixed(4)},setpts=PTS-STARTPTS${tailLabel}`);
  labels.push(tailLabel);
  filters.push(`${labels.join('')}concat=n=${labels.length}:v=1:a=0[vout]`);

  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error',
    '-i', masterVideoPath,
    '-i', patchVideoPath,
    '-i', audioSourcePath || masterVideoPath,
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '2:a:0',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-r', '24',
    '-c:a', 'copy', '-movflags', '+faststart',
    outPath
  ]);

  let blackHits = 0;
  try {
    const { stderr } = await execFileAsync('ffmpeg', [
      '-v', 'info', '-i', outPath,
      '-vf', 'blackdetect=d=0.2:pix_th=0.10', '-an', '-f', 'null', '-'
    ]);
    blackHits = (String(stderr || '').match(/black_start:/g) || []).length;
  } catch { /* ignore */ }

  logger(`Spliced ${ordered.length} patch(es) -> ${outPath} (blackFrames=${blackHits})`);
  return { outPath, blackHits };
}
