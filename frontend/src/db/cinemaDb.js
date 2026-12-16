import Dexie from 'dexie';

/**
 * IndexedDB database for Universal AI Cinema Studio V3.0.
 * Stores all heavy project data, bibles, scenes, media blobs, subtitles,
 * and 6-hour YouTube API search caches so localStorage never overflows.
 */
export const cinemaDb = new Dexie('UniversalAICinemaStudioDB');

cinemaDb.version(1).stores({
  projects: 'id, title, genre, updatedAt, currentStage',
  mediaBlobs: 'id, projectId, kind, refId, createdAt',
  youtubeCache: 'cacheKey, fetchedAt',
  subtitles: 'id, projectId, partNumber'
});

/**
 * Save or update a movie project in IndexedDB.
 * @param {object} project
 */
export async function saveProject(project) {
  const payload = {
    ...project,
    updatedAt: Date.now()
  };
  await cinemaDb.projects.put(payload);
  return payload;
}

/**
 * Load all projects sorted by most recently updated.
 */
export async function listProjects() {
  return cinemaDb.projects.orderBy('updatedAt').reverse().toArray();
}

/**
 * Load a single project by ID.
 * @param {string} id
 */
export async function getProject(id) {
  return cinemaDb.projects.get(id);
}

/**
 * Delete a project and its associated media blobs and subtitles.
 * @param {string} id
 */
export async function deleteProject(id) {
  await cinemaDb.transaction('rw', cinemaDb.projects, cinemaDb.mediaBlobs, cinemaDb.subtitles, async () => {
    await cinemaDb.projects.delete(id);
    await cinemaDb.mediaBlobs.where('projectId').equals(id).delete();
    await cinemaDb.subtitles.where('projectId').equals(id).delete();
  });
}

/**
 * Save a binary Blob (reference image, audio beat, etc.) into IndexedDB.
 */
export async function saveMediaBlob({ id, projectId, kind, refId, blob, fileName }) {
  const record = {
    id: id || `${projectId}:${kind}:${refId}`,
    projectId,
    kind,
    refId,
    blob,
    mimeType: blob?.type || 'application/octet-stream',
    fileName: fileName || 'media.bin',
    createdAt: Date.now()
  };
  await cinemaDb.mediaBlobs.put(record);
  return record;
}

/**
 * Retrieve all media blobs for a project.
 */
export async function getProjectMediaBlobs(projectId) {
  return cinemaDb.mediaBlobs.where('projectId').equals(projectId).toArray();
}

/**
 * Retrieve a single media blob by ID.
 */
export async function getMediaBlob(id) {
  return cinemaDb.mediaBlobs.get(id);
}

/**
 * Export a full project (including base64-encoded media blobs) as JSON.
 */
export async function exportProjectAsJson(projectId) {
  const project = await getProject(projectId);
  if (!project) throw new Error('Project not found');
  const blobs = await getProjectMediaBlobs(projectId);
  const subs = await cinemaDb.subtitles.where('projectId').equals(projectId).toArray();

  const serializedBlobs = await Promise.all(
    blobs.map(async (b) => {
      const dataUrl = await blobToDataUrl(b.blob);
      return { ...b, blob: undefined, dataUrl };
    })
  );

  return JSON.stringify(
    {
      schemaVersion: '3.0.0',
      exportedAt: new Date().toISOString(),
      project,
      mediaBlobs: serializedBlobs,
      subtitles: subs
    },
    null,
    2
  );
}

/**
 * Import a project JSON bundle back into IndexedDB.
 */
export async function importProjectFromJson(jsonString) {
  const parsed = JSON.parse(jsonString);
  if (!parsed?.project?.id) {
    throw new Error('Invalid project export file');
  }
  const project = {
    ...parsed.project,
    updatedAt: Date.now()
  };
  await cinemaDb.projects.put(project);

  if (Array.isArray(parsed.mediaBlobs)) {
    for (const item of parsed.mediaBlobs) {
      if (item.dataUrl) {
        const blob = await dataUrlToBlob(item.dataUrl);
        await cinemaDb.mediaBlobs.put({
          id: item.id,
          projectId: project.id,
          kind: item.kind,
          refId: item.refId,
          blob,
          mimeType: item.mimeType || blob.type,
          fileName: item.fileName || 'imported.bin',
          createdAt: item.createdAt || Date.now()
        });
      }
    }
  }

  if (Array.isArray(parsed.subtitles)) {
    for (const sub of parsed.subtitles) {
      await cinemaDb.subtitles.put(sub);
    }
  }
  return project;
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}
