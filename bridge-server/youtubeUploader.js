import fs from 'node:fs';
import path from 'node:path';
import { google } from 'googleapis';

const TOKENS_PATH = path.resolve('oauth-tokens.json');
const CLIENT_SECRET_PATH = path.resolve('client_secret.json');

export function getOAuthClient() {
  if (!fs.existsSync(CLIENT_SECRET_PATH)) {
    throw new Error(
      'Missing bridge-server/client_secret.json. Download OAuth2 Desktop credentials from Google Cloud Console.'
    );
  }
  const creds = JSON.parse(fs.readFileSync(CLIENT_SECRET_PATH, 'utf-8'));
  const { client_id, client_secret, redirect_uris } = creds.installed || creds.web || {};
  const oauth2Client = new google.auth.OAuth2(client_id, client_secret, redirect_uris?.[0] || 'http://localhost:3456/oauth2callback');

  if (fs.existsSync(TOKENS_PATH)) {
    const tokens = JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf-8'));
    oauth2Client.setCredentials(tokens);
  }
  return oauth2Client;
}

/**
 * Upload final MP4 to YouTube strictly as a Private or Unlisted Draft.
 * Never auto-publishes publicly without explicit user confirmation.
 */
export async function uploadYouTubeDraft({
  videoPath,
  title,
  description,
  tags = [],
  privacyStatus = 'private',
  logger = console.log
}) {
  if (!fs.existsSync(videoPath)) {
    throw new Error(`Video file not found for upload: ${videoPath}`);
  }
  if (!fs.existsSync(TOKENS_PATH)) {
    throw new Error('YouTube OAuth tokens missing. Visit /api/youtube/auth-url to authorize first.');
  }

  // Safety Lock: only private or unlisted allowed for automated drafts
  const safePrivacy = privacyStatus === 'unlisted' ? 'unlisted' : 'private';

  const auth = getOAuthClient();
  const youtube = google.youtube({ version: 'v3', auth });

  logger(`Starting resumable YouTube Draft upload (${safePrivacy}): ${title}`);
  const res = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: (title || 'AI Cinema Draft').slice(0, 100),
        description: description || '',
        tags: tags.slice(0, 20),
        categoryId: '24'
      },
      status: {
        privacyStatus: safePrivacy,
        selfDeclaredMadeForKids: false
      }
    },
    media: {
      body: fs.createReadStream(videoPath)
    }
  });

  logger(`YouTube Draft uploaded! Video ID: ${res.data.id} (${safePrivacy})`);
  return {
    videoId: res.data.id,
    privacyStatus: safePrivacy,
    studioUrl: `https://studio.youtube.com/video/${res.data.id}/edit`
  };
}
