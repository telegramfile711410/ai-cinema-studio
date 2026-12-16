import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * Scan audio file duration using ffprobe.
 */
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
 * Assemble a Part using low-RAM FFmpeg concat demuxer (-f concat -safe 0),
 * mixing narration audio, optional ducked BGM, and optional .srt burn-in.
 */
export async function assemblePart({
  projectDir,
  partNumber,
  clipPaths,
  narrationAudioPaths = [],
  bgmPath = null,
  srtPath = null,
  burnSubtitles = false,
  logger = console.log
}) {
  const outputDir = path.join(projectDir, 'output');
  fs.mkdirSync(outputDir, { recursive: true });

  const validClips = clipPaths.filter((p) => p && fs.existsSync(p));
  if (validClips.length === 0) {
    throw new Error(`No video clips found for Part ${partNumber}`);
  }

  // 1. Write concat list for video clips
  const concatTxt = path.join(outputDir, `part_${partNumber}_clips.txt`);
  fs.writeFileSync(
    concatTxt,
    validClips.map((p) => `file '${path.resolve(p).replace(/'/g, "'\\''")}'`).join('\n'),
    'utf-8'
  );

  const rawVideoPath = path.join(outputDir, `part_${partNumber}_video_raw.mp4`);
  await execFileAsync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', concatTxt, '-c', 'copy', rawVideoPath]);
  logger(`Part ${partNumber}: concatenated ${validClips.length} clips (low-RAM copy).`);

  // 2. Concatenate narration audio beats if present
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

  // 3. Final Part mux (with optional ducked BGM and .srt burn-in)
  const finalPartPath = path.join(outputDir, `part_${partNumber}_final.mp4`);
  const args = ['-y', '-i', rawVideoPath];

  if (mergedAudioPath) args.push('-i', mergedAudioPath);
  if (bgmPath && fs.existsSync(bgmPath)) args.push('-i', bgmPath);

  if (burnSubtitles && srtPath && fs.existsSync(srtPath)) {
    const escapedSrt = path.resolve(srtPath).replace(/\\/g, '/').replace(/:/g, '\\:');
    args.push('-vf', `subtitles='${escapedSrt}'`);
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21');
  } else {
    args.push('-c:v', 'copy');
  }

  if (mergedAudioPath && bgmPath && fs.existsSync(bgmPath)) {
    args.push(
      '-filter_complex',
      '[1:a]volume=1.0[narr];[2:a]volume=0.18[bgm];[narr][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]',
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-c:a',
      'aac'
    );
  } else if (mergedAudioPath) {
    args.push('-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-shortest');
  }

  args.push(finalPartPath);
  await execFileAsync('ffmpeg', args);
  logger(`Part ${partNumber} rendered -> ${finalPartPath}`);
  return finalPartPath;
}

/**
 * Lossless final merge of all Part MP4s for 2-hour movies.
 */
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
