/**
 * AnikotoTV catalogue adapter with MegaPlay embedded playback.
 * Anikoto publishes recent titles and full series/episode records.
 */
const API = "https://anikotoapi.site";
const PLAYER = "https://megaplay.buzz";
const PAGE_SIZE = 20;
const pageCache = new Map();
const seriesCache = new Map();

async function request(path, signal) {
  const response = await fetch(API + path, { headers: { Accept: "application/json" }, signal, cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 429
    ? "Anikoto is rate-limiting requests. Wait a moment and try again."
    : response.status === 404 ? "This title is not available on Anikoto."
    : "Anikoto request failed (" + response.status + ").");
  const payload = await response.json();
  if (payload?.ok === false || payload?.success === false || payload?.error) throw new Error(payload.error?.message || payload.message || "Anikoto could not complete the request.");
  return payload;
}
function rows(payload) {
  if (Array.isArray(payload)) return payload;
  for (const value of [payload?.anime, payload?.data, payload?.results, payload?.items]) {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.anime)) return value.anime;
  }
  return [];
}
function safeImage(value) {
  try { const u = new URL(value); return u.protocol === "https:" ? u.href : ""; } catch { return ""; }
}
function normaliseTitle(item) {
  if (!item || typeof item !== "object") return null;
  const id = item.id ?? item.anime_id ?? item.animeId ?? item.slug;
  const name = item.title ?? item.name ?? item.anime_title ?? item.jname;
  if (id == null || !name) return null;
  const poster = safeImage(item.poster ?? item.poster_url ?? item.image ?? item.img ?? item.thumbnail);
  const genres = Array.isArray(item.genres) ? item.genres.join(", ") : Array.isArray(item.terms_by_type?.genre) ? item.terms_by_type.genre.join(", ") : "";
  return { id: String(id), attributes: {
    canonicalTitle: String(name), titles: { en: String(item.title ?? name), jp: String(item.jname ?? item.japanese_title ?? "") },
    posterImage: { small: poster, medium: poster, large: poster },
    startDate: String(item.year ?? item.release_year ?? item.aired ?? "").slice(0, 10),
    subtype: String(item.type ?? item.format ?? "Anime"), synopsis: String(item.synopsis ?? item.description ?? ""),
    ageRating: String(item.rating ?? ""), episodeCount: Number(item.episodes_count ?? item.episode_count ?? item.total_episodes ?? 0),
    genres, source: "AnikotoTV"
  }};
}
function safeEmbed(value, episodeId, language) {
  const candidate = value || (episodeId ? PLAYER + "/stream/s-2/" + encodeURIComponent(episodeId) + "/" + language : "");
  try {
    const u = new URL(candidate);
    return u.protocol === "https:" && ["megaplay.buzz", "www.megaplay.buzz"].includes(u.hostname) && u.pathname.startsWith("/stream/") ? u.href : "";
  } catch { return ""; }
}
function normaliseEpisode(item, index) {
  const number = Number(item.number ?? item.episode_number ?? item.ep ?? index + 1);
  if (!Number.isFinite(number) || number < 1) return null;
  const embedId = item.episode_embed_id ?? item.embed_id ?? item.id;
  const links = item.embed_url ?? item.embed_urls ?? item;
  const sub = safeEmbed(links?.sub ?? links?.SUB, embedId, "sub");
  const dub = safeEmbed(links?.dub ?? links?.DUB, embedId, "dub");
  return { id: String(embedId ?? number), attributes: {
    number, canonicalTitle: String(item.title ?? item.name ?? item.episode_title ?? "Episode " + number),
    length: Number(item.duration ?? item.runtime ?? 0) || null,
    available: { sub: Boolean(sub), dub: Boolean(dub) }, embed: { sub, dub }, embedId: String(embedId ?? "")
  }};
}
function unwrapSeries(payload) {
  const data = payload?.data ?? payload?.result ?? payload;
  return { anime: data?.anime ?? data?.series ?? data, episodes: data?.episodes ?? data?.anime?.episodes ?? [] };
}
async function getSeries(id, signal) {
  let pending = seriesCache.get(String(id));
  if (!pending) {
    pending = request("/series/" + encodeURIComponent(id), signal);
    seriesCache.set(String(id), pending);
    pending.catch(() => { if (seriesCache.get(String(id)) === pending) seriesCache.delete(String(id)); });
  }
  return pending;
}
export const kitsuAnimeCatalogManifest = Object.freeze({
  id: "kairo-anikoto-player", name: "AnikotoTV Anime & Player", version: "3.0.0",
  runtime: "kairo-catalog-v1", kind: "built-in", contentTypes: ["anime", "video"],
  capabilities: ["browse", "search", "details", "episodes", "sub", "dub", "embedded-playback"],
  allowedOrigins: ["https://anikotoapi.site", "https://megaplay.buzz"],
  description: "AnikotoTV live catalogue and MegaPlay embedded player with available Sub/Dub episodes."
});
export const kitsuAnimeCatalog = Object.freeze({
  manifest: kitsuAnimeCatalogManifest,
  async browse({ offset = 0, signal } = {}) {
    const page = Math.floor(Math.max(0, Number(offset) || 0) / PAGE_SIZE) + 1;
    let payload = pageCache.get(page);
    if (!payload) {
      payload = await request("/recent-anime?page=" + page + "&per_page=" + PAGE_SIZE, signal);
      pageCache.set(page, payload);
    }
    const pagination = payload?.pagination ?? payload?.data?.pagination ?? {};
    const items = rows(payload).map(normaliseTitle).filter(Boolean);
    const hasMore = pagination.has_next ?? pagination.hasNext ?? pagination.has_more ?? items.length === PAGE_SIZE;
    return { items, nextOffset: page * PAGE_SIZE, hasMore: Boolean(hasMore) };
  },
  async search(term, { signal } = {}) {
    const q = String(term || "").trim().toLocaleLowerCase().slice(0, 120);
    if (q.length < 2) return [];
    // The public API documents a recent feed, not a dedicated search route.
    const pages = await Promise.all([1, 2, 3].map(async (page) => {
      let payload = pageCache.get(page);
      if (!payload) {
        payload = await request("/recent-anime?page=" + page + "&per_page=" + PAGE_SIZE, signal);
        pageCache.set(page, payload);
      }
      return rows(payload);
    }));
    const seen = new Set();
    return pages.flat().map(normaliseTitle).filter((item) => {
      if (!item || seen.has(item.id)) return false;
      seen.add(item.id);
      const a = item.attributes;
      return [a.canonicalTitle, a.titles.jp, a.genres, a.synopsis].join(" ").toLocaleLowerCase().includes(q);
    });
  },
  async details(id, { signal } = {}) {
    const payload = await getSeries(id, signal);
    const { anime } = unwrapSeries(payload);
    const item = normaliseTitle({ ...anime, id: anime?.id ?? id });
    if (!item) throw new Error("Anikoto did not return valid title details.");
    return { anime: item, watchLinks: [] };
  },
  async episodes(id, { offset = 0, signal } = {}) {
    const payload = await getSeries(id, signal);
    const { episodes } = unwrapSeries(payload);
    const all = (Array.isArray(episodes) ? episodes : []).map(normaliseEpisode).filter(Boolean);
    const start = Math.max(0, Number(offset) || 0), items = all.slice(start, start + PAGE_SIZE);
    return { items, nextOffset: start + items.length, hasMore: start + items.length < all.length };
  }
});
export function resolveAnimeEpisodeStream(value) {
  let u;
  try { u = new URL(String(value || "")); } catch { throw new Error("Invalid Anikoto player URL."); }
  if (u.protocol !== "https:" || !["megaplay.buzz", "www.megaplay.buzz"].includes(u.hostname) || !u.pathname.startsWith("/stream/")) {
    throw new Error("Only official MegaPlay embeds supplied by Anikoto are supported.");
  }
  return { url: u.href, streamType: "embed", subtitles: [], mediaNote: "AnikotoTV source · MegaPlay embedded player." };
}
