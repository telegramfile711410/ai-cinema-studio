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
 * Turn a static image (e.g. Pollinations / NASA / Wikimedia) into a smooth Ken Burns zoom-in clip.
 */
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
  bgmPath = null,
  srtPath = null,
  burnSubtitles = false,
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

  const concatTxt = path.join(outputDir, `part_${partNumber}_clips.txt`);
  fs.writeFileSync(
    concatTxt,
    validClips.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'),
    'utf-8'
  );

  const rawVideoPath = path.join(outputDir, `part_${partNumber}_video_raw.mp4`);
  await execFileAsync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', concatTxt, '-c', 'copy', rawVideoPath]);
  logger(`Part ${partNumber}: concatenated ${validClips.length} clips (low-RAM copy).`);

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

  const finalPartPath = path.join(outputDir, `part_${partNumber}_final.mp4`);
  const args = ['-y', '-i', rawVideoPath];

  if (mergedAudioPath) args.push('-i', mergedAudioPath);
  if (bgmPath && fs.existsSync(bgmPath)) args.push('-i', bgmPath);

  const vfFilters = [];
  if (format === 'shorts') {
    vfFilters.push('scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1');
  }
  if (removeWatermark) {
    // FFmpeg delogo requires numeric pixel coordinates (no iw/ih expressions)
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
    const dx = Math.max(0, dw - 160);
    const dy = Math.max(0, dh - 55);
    vfFilters.push(`delogo=x=${dx}:y=${dy}:w=150:h=45`);
  }
  if (COLOR_GRADE_FILTERS[colorGrade]) {
    vfFilters.push(COLOR_GRADE_FILTERS[colorGrade]);
  }
  if (burnSubtitles && srtPath && fs.existsSync(srtPath)) {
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

  if (vfFilters.length > 0) {
    args.push('-vf', vfFilters.join(','));
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21');
  } else {
    args.push('-c:v', 'copy');
  }

  const lufsFilter = normalizeLoudness ? ',loudnorm=I=-14:TP=-1.5:LRA=11' : '';
  if (mergedAudioPath && bgmPath && fs.existsSync(bgmPath)) {
    args.push(
      '-filter_complex',
      `[1:a]volume=1.0[narr];[2:a]volume=0.18[bgm];[narr][bgm]amix=inputs=2:duration=first:dropout_transition=2${lufsFilter}[aout]`,
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:a',
      'aac'
    );
  } else if (mergedAudioPath) {
    const afChain = normalizeLoudness ? 'loudnorm=I=-14:TP=-1.5:LRA=11,apad' : 'apad';
    args.push('-af', afChain);
    args.push('-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-shortest');
  }

  args.push(finalPartPath);
  await execFileAsync('ffmpeg', args);
  logger(`Part ${partNumber} rendered (grade: ${colorGrade}) -> ${finalPartPath}`);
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
