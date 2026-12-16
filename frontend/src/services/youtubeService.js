import { cinemaDb } from '../db/cinemaDb';
import { loadSettings } from '../db/settingsStore';

const YT_API = 'https://www.googleapis.com/youtube/v3';
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

function getPublishedAfterIso(windowKey) {
  const now = Date.now();
  const days = windowKey === '24h' ? 1 : windowKey === '7d' ? 7 : 30;
  return new Date(now - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Quota-Safe YouTube Data API v3 Outlier Search:
 * - Caches in IndexedDB for 6 hours
 * - Batches up to 50 video IDs per videos.list call
 * - Batches up to 50 channel IDs per channels.list call
 * - Computes Outlier Score = Video Views / Channel Subscribers
 */
export async function searchYouTubeOutliers({ query, region = 'GLOBAL', windowKey = '7d', forceRefresh = false }) {
  const settings = loadSettings();
  const apiKey = settings.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('YOUTUBE_API_KEY is missing. Please add it in Settings.');
  }

  const cacheKey = `${query.trim().toLowerCase()}|${region}|${windowKey}`;
  if (!forceRefresh) {
    const cached = await cinemaDb.youtubeCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < SIX_HOURS_MS) {
      return { items: cached.items, fromCache: true, fetchedAt: cached.fetchedAt };
    }
  }

  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    q: query,
    order: 'viewCount',
    maxResults: '30',
    publishedAfter: getPublishedAfterIso(windowKey),
    key: apiKey
  });
  if (region && region !== 'GLOBAL') {
    searchParams.set('regionCode', region);
  }

  const searchRes = await fetch(`${YT_API}/search?${searchParams.toString()}`);
  if (!searchRes.ok) {
    throw new Error(`YouTube search.list failed (${searchRes.status}): ${await searchRes.text()}`);
  }
  const searchJson = await searchRes.json();
  const videoIds = (searchJson.items || []).map((i) => i.id?.videoId).filter(Boolean);
  if (videoIds.length === 0) {
    return { items: [], fromCache: false, fetchedAt: Date.now() };
  }

  // Batch up to 50 video IDs per videos.list call
  const videoDetails = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const vParams = new URLSearchParams({
      part: 'snippet,statistics,contentDetails',
      id: chunk.join(','),
      key: apiKey
    });
    const vRes = await fetch(`${YT_API}/videos?${vParams.toString()}`);
    if (vRes.ok) {
      const vJson = await vRes.json();
      videoDetails.push(...(vJson.items || []));
    }
  }

  // Batch up to 50 unique channel IDs per channels.list call
  const uniqueChannelIds = [...new Set(videoDetails.map((v) => v.snippet?.channelId).filter(Boolean))];
  const channelSubsMap = {};
  for (let i = 0; i < uniqueChannelIds.length; i += 50) {
    const chunk = uniqueChannelIds.slice(i, i + 50);
    const cParams = new URLSearchParams({
      part: 'statistics',
      id: chunk.join(','),
      key: apiKey
    });
    const cRes = await fetch(`${YT_API}/channels?${cParams.toString()}`);
    if (cRes.ok) {
      const cJson = await cRes.json();
      for (const ch of cJson.items || []) {
        channelSubsMap[ch.id] = Number(ch.statistics?.subscriberCount || 0);
      }
    }
  }

  const enriched = videoDetails
    .map((v) => {
      const views = Number(v.statistics?.viewCount || 0);
      const subs = Math.max(1, channelSubsMap[v.snippet?.channelId] || 1000);
      const outlierScore = +(views / subs).toFixed(2);
      return {
        videoId: v.id,
        title: v.snippet?.title,
        channelTitle: v.snippet?.channelTitle,
        channelId: v.snippet?.channelId,
        publishedAt: v.snippet?.publishedAt,
        thumbnail: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url,
        views,
        subscribers: subs,
        outlierScore,
        url: `https://www.youtube.com/watch?v=${v.id}`
      };
    })
    .sort((a, b) => b.outlierScore - a.outlierScore);

  const fetchedAt = Date.now();
  await cinemaDb.youtubeCache.put({ cacheKey, fetchedAt, items: enriched });
  return { items: enriched, fromCache: false, fetchedAt };
}
