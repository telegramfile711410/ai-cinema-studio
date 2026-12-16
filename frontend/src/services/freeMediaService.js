import { loadSettings } from '../db/settingsStore';

/**
 * 1. Pollinations.ai Free Image Generator (Zero API Key Needed)
 */
export function buildPollinationsImageUrl(prompt, { width = 1280, height = 720, seed } = {}) {
  const s = seed || Math.floor(Math.random() * 100000);
  const encoded = encodeURIComponent(prompt || 'cinematic film still');
  return `https://image.pollinations.ai/prompt/${encoded}?width=${width}&height=${height}&seed=${s}&nologo=true`;
}

export async function generateFreeImageBlob(prompt, options = {}) {
  const url = buildPollinationsImageUrl(prompt, options);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Pollinations image error (${res.status})`);
  }
  return await res.blob();
}

/**
 * 2. NASA Open API (Zero API Key Needed) - Space & Sci-Fi References
 */
export async function searchNasaMedia(query) {
  const url = `https://images-api.nasa.gov/search?q=${encodeURIComponent(query)}&media_type=image`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`NASA API error (${res.status})`);
  const data = await res.json();
  return (data?.collection?.items || []).slice(0, 12).map((item) => ({
    id: item.data?.[0]?.nasa_id || Math.random().toString(36).slice(2),
    source: 'NASA Open API',
    title: item.data?.[0]?.title || 'NASA Asset',
    previewUrl: item.links?.[0]?.href,
    downloadUrl: item.links?.[0]?.href,
    mediaType: 'image'
  }));
}

/**
 * 3. Wikimedia Commons (Zero API Key Needed) - Historical & Cultural References
 */
export async function searchWikimediaImages(query) {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|mime',
    iiurlwidth: '800',
    format: 'json',
    origin: '*'
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
  if (!res.ok) throw new Error(`Wikimedia API error (${res.status})`);
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});
  return pages
    .filter((p) => p.imageinfo?.[0]?.thumburl || p.imageinfo?.[0]?.url)
    .map((p) => ({
      id: String(p.pageid),
      source: 'Wikimedia Commons',
      title: (p.title || '').replace(/^File:/, ''),
      previewUrl: p.imageinfo[0].thumburl || p.imageinfo[0].url,
      downloadUrl: p.imageinfo[0].url,
      mediaType: 'image'
    }));
}

/**
 * 4. Internet Archive Free CC0 BGM & SFX (Zero API Key Needed)
 */
export async function searchFreeAudioArchive(query) {
  const q = `(${query}) AND mediatype:(audio)`;
  const params = new URLSearchParams({
    q,
    'fl[]': 'identifier,title,creator',
    rows: '12',
    page: '1',
    output: 'json'
  });
  const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`);
  if (!res.ok) throw new Error(`Internet Archive error (${res.status})`);
  const data = await res.json();
  return (data?.response?.docs || []).map((doc) => ({
    id: doc.identifier,
    source: 'Internet Archive (Free Audio)',
    title: doc.title || doc.identifier,
    creator: doc.creator || 'CC0 / Public Domain',
    archiveUrl: `https://archive.org/details/${doc.identifier}`,
    streamUrl: `https://archive.org/download/${doc.identifier}/${doc.identifier}.mp3`,
    mediaType: 'audio'
  }));
}

/**
 * 5. Pexels Free Stock Video & Photo API (Requires free PEXELS_API_KEY in Settings)
 */
export async function searchPexelsVideos(query) {
  const key = loadSettings().PEXELS_API_KEY?.trim();
  if (!key) throw new Error('Add free PEXELS_API_KEY in Settings to search Pexels 4K B-Roll.');
  const res = await fetch(
    `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=10`,
    { headers: { Authorization: key } }
  );
  if (!res.ok) throw new Error(`Pexels API error (${res.status})`);
  const data = await res.json();
  return (data.videos || []).map((v) => ({
    id: String(v.id),
    source: 'Pexels 4K B-Roll',
    title: `Pexels Clip #${v.id} (${v.duration}s)`,
    previewUrl: v.image,
    downloadUrl: v.video_files?.[0]?.link,
    mediaType: 'video'
  }));
}

/**
 * 6. Pixabay Free Stock Video/Image API (Requires free PIXABAY_API_KEY in Settings)
 */
export async function searchPixabayVideos(query) {
  const key = loadSettings().PIXABAY_API_KEY?.trim();
  if (!key) throw new Error('Add free PIXABAY_API_KEY in Settings to search Pixabay B-Roll.');
  const res = await fetch(
    `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&per_page=10`
  );
  if (!res.ok) throw new Error(`Pixabay API error (${res.status})`);
  const data = await res.json();
  return (data.hits || []).map((h) => ({
    id: String(h.id),
    source: 'Pixabay Free Video',
    title: h.tags || `Pixabay #${h.id}`,
    previewUrl: `https://i.vimeocdn.com/video/${h.picture_id}_640x360.jpg`,
    downloadUrl: h.videos?.medium?.url || h.videos?.small?.url,
    mediaType: 'video'
  }));
}
