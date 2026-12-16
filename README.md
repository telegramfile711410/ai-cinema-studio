# Universal AI Cinema Studio V3.0

End-to-end AI Film Production & Autopilot System for creating **5-minute Shorts/Short Films up to 120-minute (2-hour) multi-part feature films** across all genres, with **Audio-First Beat Sync**, **Higgsfield-style Camera/Lens Rulebooks**, **Google Flow AI CDP Automation**, **Low-RAM FFmpeg Assembly**, and **YouTube Private/Unlisted Draft Uploading**.

---

## Repository Layout

- `frontend/` — React + Vite + Tailwind CSS Web Studio (IndexedDB via `dexie`, deployable 100% free on GitHub Pages)
- `bridge-server/` — Local Companion Engine (`localhost:3456`, Express + WebSocket + Playwright CDP + FFmpeg + YouTube OAuth2 Draft Uploader)
- `scripts/trend_research.py` & `niches.json` — Automated Daily YouTube Outlier Research
- `.github/workflows/` — GitHub Pages deployment & Daily Trend Research cron

---

## 1. Free GitHub Pages Deployment

1. Push this repository to GitHub (`main` branch).
2. Go to **Settings → Pages → Source** and select **GitHub Actions**.
3. The workflow `.github/workflows/deploy-pages.yml` builds `frontend/` (`base: './'`) and publishes it automatically.
4. Open your GitHub Pages URL and click **Settings** in the studio to enter your own `GEMINI_API_KEY`, `YOUTUBE_API_KEY`, and optional keys (stored only in your browser's `localStorage`).

---

## 2. GitHub Secrets for Daily Auto-Research

In your GitHub repository, go to **Settings → Secrets and variables → Actions** and add:
- `YOUTUBE_API_KEY` — YouTube Data API v3 key
- `GEMINI_API_KEY` — Google Gemini API key
- `N8N_WEBHOOK_URL` *(optional)* — Webhook notified after daily trend generation

Run **Actions → Daily YouTube Trend & Outlier Research → Run workflow** to test immediately.

---

## 3. Local Bridge Server, Chrome CDP & FFmpeg Setup

### Prerequisites
- **Node.js 20+**
- **FFmpeg & FFprobe** installed and available in your system `PATH`
- **Google Chrome**

### Start Chrome with CDP (Log into Google Flow AI once)
- **Windows:** Double-click `bridge-server/launch-chrome-debug.bat`
- **Mac/Linux:** Run `bash bridge-server/launch-chrome-debug.sh`
- Log into `https://labs.google/fx/tools/flow` inside that Chrome window. Your session is saved in `bridge-server/flow-profile/` (gitignored).

### Start the Local Bridge Server
```bash
cd bridge-server
npm install
npm start
```
The bridge runs at `http://localhost:3456` with CORS + Private Network Access (`Access-Control-Allow-Private-Network: true`) enabled so your HTTPS GitHub Pages studio can talk directly to `localhost:3456`.

---

## 4. YouTube OAuth2 Draft Uploader Setup

1. In Google Cloud Console, enable **YouTube Data API v3**.
2. Create an **OAuth 2.0 Client ID** (Desktop App or Web App with redirect URI `http://localhost:3456/oauth2callback`).
3. Download the JSON and save it as `bridge-server/client_secret.json` (gitignored).
4. Start `bridge-server` and visit `http://localhost:3456/api/youtube/auth-url` to get the authorization URL, approve it, and save `oauth-tokens.json`.
5. All automated uploads default strictly to `privacyStatus: "private"` (or `"unlisted"`).

---

## 5. Free Online Hosting for `bridge-server/` (Hugging Face Spaces — 16GB RAM)

To run **Free Edge TTS**, **FFmpeg Assembly**, and **YouTube Draft Upload** online without keeping your PC running:
1. Create a new **Docker Space** on [Hugging Face Spaces](https://huggingface.co/new-space) (16GB RAM free tier).
2. Upload the contents of `bridge-server/` (including `Dockerfile` and `.dockerignore`).
3. Once running, copy your Space URL (e.g. `https://yourname-ai-cinema-bridge.hf.space`) and paste it into **Studio Settings → Local Bridge Server URL**.
*(Note: Google Flow AI Chrome CDP automation still requires running `bridge-server` locally on your PC where Chrome is signed into Flow AI.)*

---

## 6. n8n Webhook Integration (Optional)

Set `N8N_WEBHOOK_URL` in **Studio Settings** (or GitHub Secrets) to receive JSON payloads when Daily Auto-Research or Mode 2 Daily Hands-Free Video Factory completes. You can also trigger `POST http://localhost:3456/api/autopilot/daily-run` from an n8n HTTP Request node.
