/**
 * Kairo's browser-safe anime catalogue adapter.
 *
 * Catalogue metadata and official watch links only. This module intentionally
 * has no stream resolver: Kitsu episode records are not playable media URLs.
 */
const API_BASE = "https://kitsu.io/api/edge";
const REQUEST_TIMEOUT_MS = 15000;
const PAGE_SIZE = 20;
const MAX_QUERY_LENGTH = 120;
const BLOCKED_RATINGS = new Set(["R18", "R", "R+", "TV-MA", "MA"]);

export const kitsuAnimeCatalogManifest = Object.freeze({
  id: "kairo-kitsu-anime",
  name: "Kitsu Anime Catalogue",
  version: "1.0.0",
  runtime: "kairo-catalog-v1",
  kind: "built-in",
  contentTypes: ["anime"],
  capabilities: ["search", "details", "episodes", "external-links"],
  allowedOrigins: ["https://kitsu.io", "https://media.kitsu.io"],
  description: "Browse anime metadata, episode listings and provider links. Catalogue-only; no in-player stream resolver."
});

function safeId(value) {
  const id = String(value ?? "").trim();
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error("The selected anime ID is invalid.");
  return encodeURIComponent(id);
}

function isAllowedArtwork(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "media.kitsu.io";
  } catch {
    return false;
  }
}

function normaliseAnime(item) {
  const attrs = item?.attributes || {};
  const rating = String(attrs.ageRating || "").toUpperCase();
  const guide = String(attrs.ageRatingGuide || "").toLowerCase();
  if (!item?.id || BLOCKED_RATINGS.has(rating) || guide.includes("mature") || attrs.nsfw === true) return null;
  const artwork = attrs.posterImage || {};
  return {
    ...item,
    attributes: {
      ...attrs,
      posterImage: {
        small: isAllowedArtwork(artwork.small) ? artwork.small : "",
        medium: isAllowedArtwork(artwork.medium) ? artwork.medium : "",
        large: isAllowedArtwork(artwork.large) ? artwork.large : ""
      }
    }
  };
}

function normaliseWatchLink(item) {
  const attrs = item?.attributes || {};
  let url;
  try {
    url = new URL(attrs.url || "");
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return {
    ...item,
    attributes: {
      ...attrs,
      url: url.href,
      siteName: String(attrs.siteName || attrs.name || "Official streaming service").slice(0, 100)
    }
  };
}

async function request(path, { signal } = {}) {
  if (!path.startsWith("/") || path.startsWith("//")) throw new Error("Invalid catalogue request.");
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_BASE + path, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      headers: { Accept: "application/vnd.api+json" },
      signal: controller.signal
    });
    if (!response.ok) {
      if (response.status === 429) throw new Error("Anime catalogue is rate-limiting requests. Wait a moment and try again.");
      throw new Error("Anime catalogue returned HTTP " + response.status + ".");
    }
    const payload = await response.json();
    if (!payload || typeof payload !== "object" || (!Array.isArray(payload.data) && payload.data == null)) {
      throw new Error("Anime catalogue returned an invalid response.");
    }
    return payload;
  } catch (error) {
    if (error?.name === "AbortError") throw new Error(signal?.aborted ? "Catalogue request cancelled." : "Anime catalogue request timed out.");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

export const kitsuAnimeCatalog = Object.freeze({
  manifest: kitsuAnimeCatalogManifest,

  async browse({ offset = 0, signal } = {}) {
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    const params = new URLSearchParams();
    params.set("page[limit]", "18");
    params.set("page[offset]", String(start));
    params.set("sort", "-userCount");
    const result = await request("/anime?" + params.toString(), { signal });
    const items = (Array.isArray(result.data) ? result.data : []).map(normaliseAnime).filter(Boolean);
    return { items, nextOffset: start + (Array.isArray(result.data) ? result.data.length : 0), hasMore: Boolean(result.links?.next) };
  },

  async search(term, { signal } = {}) {
    const query = String(term ?? "").trim().slice(0, MAX_QUERY_LENGTH);
    if (!query) return [];
    const params = new URLSearchParams();
    params.set("filter[text]", query);
    params.set("page[limit]", "18");
    params.set("sort", "-userCount");
    const result = await request("/anime?" + params.toString(), { signal });
    return (Array.isArray(result.data) ? result.data : []).map(normaliseAnime).filter(Boolean);
  },

  async details(animeId, { signal } = {}) {
    const result = await request("/anime/" + safeId(animeId) + "?include=streamingLinks", { signal });
    const anime = normaliseAnime(result.data);
    if (!anime) throw new Error("This title is unavailable or does not meet the catalogue's content filter.");
    const watchLinks = (result.included || [])
      .filter((item) => item.type === "streamingLinks")
      .map(normaliseWatchLink)
      .filter(Boolean);
    return { anime, watchLinks };
  },

  async episodes(animeId, { offset = 0, signal } = {}) {
    const start = Math.max(0, Math.floor(Number(offset) || 0));
    const params = new URLSearchParams();
    params.set("page[limit]", String(PAGE_SIZE));
    params.set("page[offset]", String(start));
    params.set("sort", "number");
    const result = await request("/anime/" + safeId(animeId) + "/episodes?" + params.toString(), { signal });
    const items = Array.isArray(result.data) ? result.data : [];
    return {
      items,
      nextOffset: start + items.length,
      hasMore: Boolean(result.links?.next)
    };
  }
});


/** Validate a user-supplied authorized direct media URL for the native player. */
export function resolveAnimeEpisodeStream(value) {
  let url;
  try { url = new URL(String(value || "").trim()); } catch { throw new Error("Enter a valid direct video URL."); }
  if (url.protocol !== "https:") throw new Error("Playback URLs must use HTTPS.");
  if (url.username || url.password) throw new Error("Embedded URL credentials are not supported.");
  const path = url.pathname.toLowerCase();
  const streamType = path.endsWith(".m3u8") ? "hls" : /\.(mp4|m4v)$/.test(path) ? "mp4" : /\.webm$/.test(path) ? "webm" : /\.(ogv|ogg)$/.test(path) ? "ogg" : "";
  if (!streamType) throw new Error("Use a direct .mp4, .m4v, .webm, .ogv or .m3u8 URL.");
  return { url: url.href, streamType, subtitles: [], mediaNote: "User-supplied direct media. Playback depends on provider access and browser codec support." };
}
