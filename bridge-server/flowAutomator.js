import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);

export class FlowAutomator {
  constructor({ selectorsPath, cdpUrl = 'http://localhost:9222', logger = console.log }) {
    this.selectorsPath = selectorsPath;
    this.cdpUrl = cdpUrl;
    this.logger = logger;
    this.browser = null;
    this.paused = false;
    this.resumeResolver = null;
  }

  loadSelectors() {
    const raw = fs.readFileSync(this.selectorsPath, 'utf-8');
    return JSON.parse(raw);
  }

  pause() {
    this.paused = true;
    this.logger('Flow AI automation paused by user.');
  }

  resume() {
    this.paused = false;
    if (this.resumeResolver) {
      this.resumeResolver();
      this.resumeResolver = null;
    }
    this.logger('Flow AI automation resumed.');
  }

  async waitIfPaused(reason = 'Paused') {
    if (!this.paused) return;
    this.logger(`Waiting for manual resume: ${reason}`);
    await new Promise((resolve) => {
      this.resumeResolver = resolve;
    });
  }

  async connect() {
    if (this.browser?.isConnected()) return this.browser;
    this.browser = await chromium.connectOverCDP(this.cdpUrl);
    this.logger(`Connected to Chrome CDP at ${this.cdpUrl}`);
    return this.browser;
  }

  async disconnect() {
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
      this.logger('Released Chrome CDP connection (Low-RAM safe).');
    }
  }

  /**
   * Extract last frame from a generated scene clip using FFmpeg (-sseof -0.1 -vframes 1).
   */
  async extractLastFrame(videoPath, outputPngPath) {
    await execFileAsync('ffmpeg', [
      '-y',
      '-sseof',
      '-0.1',
      '-i',
      videoPath,
      '-vframes',
      '1',
      '-q:v',
      '2',
      outputPngPath
    ]);
    this.logger(`Extracted last frame: ${path.basename(outputPngPath)}`);
    return outputPngPath;
  }

  /**
   * Queue a single scene in Google Flow AI using externalized selectors.
   * Attaches locked character reference images + previous scene's last frame if available.
   */
  async generateSceneClip({ scene, projectDir, refImagePaths = [], lastFramePath = null, aspectRatio = '16:9' }) {
    await this.waitIfPaused('Before scene start');
    const selectors = this.loadSelectors();
    const browser = await this.connect();
    const context = browser.contexts()[0];
    const page = context?.pages()?.[0] || (await context.newPage());

    if (!page.url().includes('labs.google')) {
      await page.goto(selectors.flowUrl, { waitUntil: 'domcontentloaded' });
    }

    const sceneTag = `scene_${String(scene.sceneNumber).padStart(3, '0')}`;
    const clipsDir = path.join(projectDir, 'clips');
    fs.mkdirSync(clipsDir, { recursive: true });
    const outVideoPath = path.join(clipsDir, `${sceneTag}.mp4`);
    const outLastFramePath = path.join(clipsDir, `${sceneTag}_last.png`);

    try {
      // Attach visual references (last frame for continuity + locked character face refs)
      const filesToAttach = [lastFramePath, ...refImagePaths].filter((p) => p && fs.existsSync(p));
      if (filesToAttach.length > 0) {
        const fileInput = page.locator(selectors.uploadReferenceInput).first();
        if ((await fileInput.count()) > 0) {
          await fileInput.setInputFiles(filesToAttach);
          this.logger(`Attached ${filesToAttach.length} visual anchor(s) for ${sceneTag}`);
        }
      }

      // Open Flow Settings popover if present to set Video mode, Aspect Ratio, and x1 (credit saver)
      if (selectors.settingsTrigger) {
        const stBtn = page.locator(selectors.settingsTrigger).first();
        if ((await stBtn.count()) > 0) {
          await stBtn.click().catch(() => {});
          if (selectors.videoModeRadio) {
            await page.locator(selectors.videoModeRadio).first().click().catch(() => {});
          }
          const arSelector = aspectRatio === '9:16' ? selectors.aspectRatio9x16 : selectors.aspectRatio16x9;
          await page.locator(arSelector).first().click().catch(() => {});
          if (selectors.outputsPerPrompt1) {
            await page.locator(selectors.outputsPerPrompt1).first().click().catch(() => {});
          }
          await page.keyboard.press('Escape').catch(() => {});
        }
      }

      // Fill prompt
      const promptBox = page.locator(selectors.promptTextarea).first();
      await promptBox.waitFor({ timeout: 10000 });
      await promptBox.fill(scene.i2vPrompt || scene.imagePrompt || '');

      // Click Generate
      const genBtn = page.locator(selectors.generateButton).first();
      await genBtn.waitFor({ timeout: 8000 });
      await genBtn.click();
      this.logger(`Submitted ${sceneTag} to Google Flow AI...`);

      // Wait for download button to appear
      const dlBtn = page.locator(selectors.downloadVideoButton).first();
      await dlBtn.waitFor({ timeout: 240000 });

      const [download] = await Promise.all([page.waitForEvent('download'), dlBtn.click()]);
      await download.saveAs(outVideoPath);
      this.logger(`Downloaded ${sceneTag}.mp4`);

      // Auto Last-Frame Continuity Extraction
      await this.extractLastFrame(outVideoPath, outLastFramePath);

      return { videoPath: outVideoPath, lastFramePath: outLastFramePath };
    } catch (err) {
      // Semi-Auto Fallback: pause gracefully on DOM mismatch and let user resolve & resume
      this.logger(`Flow UI mismatch on ${sceneTag}: ${err.message}. Pausing for manual intervention...`);
      this.paused = true;
      await this.waitIfPaused(`Resolve ${sceneTag} in Chrome and click Resume Flow`);
      return { videoPath: fs.existsSync(outVideoPath) ? outVideoPath : null, lastFramePath: null };
    }
  }
}
