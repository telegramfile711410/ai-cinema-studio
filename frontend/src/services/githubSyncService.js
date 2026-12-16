import { loadSettings } from '../db/settingsStore';

/**
 * Push/backup project manifest and locked Bibles to the user's GitHub repository
 * using their Personal Access Token (stored only in localStorage).
 */
export async function syncProjectToGitHub(project) {
  const settings = loadSettings();
  const token = settings.GITHUB_TOKEN?.trim();
  const repo = settings.GITHUB_REPO?.trim();

  if (!token || !repo || !repo.includes('/')) {
    throw new Error('Configure GITHUB_TOKEN and GITHUB_REPO (owner/repo) in Settings first.');
  }

  const safeSlug = (project.stage1?.title || project.title || project.id)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const filePath = `cinema-backups/${safeSlug || project.id}.json`;
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${filePath}`;

  // Check if file already exists to obtain its SHA for update
  let existingSha;
  const getRes = await fetch(apiUrl, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json'
    }
  });
  if (getRes.ok) {
    const existing = await getRes.json();
    existingSha = existing.sha;
  }

  const payload = {
    syncedAt: new Date().toISOString(),
    project
  };
  const contentBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(payload, null, 2))));

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message: `chore(cinema-sync): backup ${project.stage1?.title || project.id}`,
      content: contentBase64,
      ...(existingSha ? { sha: existingSha } : {})
    })
  });

  if (!putRes.ok) {
    throw new Error(`GitHub Sync failed (${putRes.status}): ${await putRes.text()}`);
  }
  return await putRes.json();
}
