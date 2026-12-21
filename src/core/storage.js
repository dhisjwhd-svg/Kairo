const STORAGE_KEY = "kairo.local.v1";

const EMPTY_STATE = {
  version: 1,
  favourites: [],
  progress: {},
  disabledSources: [],
  importedManifests: [],
  importedRepositories: [],
  enabledModules: []
};

export function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || saved.version !== 1) return structuredClone(EMPTY_STATE);
    return {
      ...structuredClone(EMPTY_STATE),
      ...saved,
      favourites: Array.isArray(saved.favourites) ? saved.favourites : [],
      progress: saved.progress && typeof saved.progress === "object" ? saved.progress : {},
      disabledSources: Array.isArray(saved.disabledSources) ? saved.disabledSources : [],
      importedManifests: Array.isArray(saved.importedManifests) ? saved.importedManifests : [],
      importedRepositories: Array.isArray(saved.importedRepositories) ? saved.importedRepositories : [],
      enabledModules: Array.isArray(saved.enabledModules) ? saved.enabledModules : []
    };
  } catch {
    return structuredClone(EMPTY_STATE);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function progressKey(sourceId, episodeId) {
  return sourceId + ":" + episodeId;
}

export function toggleFavourite(state, sourceId, seriesId) {
  const key = sourceId + ":" + seriesId;
  const exists = state.favourites.includes(key);
  state.favourites = exists
    ? state.favourites.filter((item) => item !== key)
    : [...state.favourites, key];
  saveState(state);
  return !exists;
}

export function writeProgress(state, record) {
  const key = progressKey(record.sourceId, record.episodeId);
  state.progress[key] = { ...record, updatedAt: Date.now() };
  saveState(state);
}

export function isFavourite(state, sourceId, seriesId) {
  return state.favourites.includes(sourceId + ":" + seriesId);
}