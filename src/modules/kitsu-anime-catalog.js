/**
 * Browser integration for AniPM's public anime catalogue and official player.
 */
const API = "https://ani.pm/api/partner/v1";
const PAGE_SIZE = 20;
const cache = new Map();

async function get(path, signal) {
  const response = await fetch(API + path, { headers: { Accept: "application/json" }, signal, cache: "no-store" });
  if (!response.ok) throw new Error(response.status === 404 ? "This title is not available on AniPM." : "AniPM request failed (" + response.status + ").");
  const payload = await response.json();
  if (payload?.error) throw new Error(payload.error.message || "AniPM request failed.");
  return payload?.data ?? payload;
}
function title(item) {
  if (!item || !Number.isInteger(Number(item.anilistId)) || item.adult === true) return null;
  const poster = typeof item.poster === "string" && item.poster.startsWith("https://") ? item.poster : "";
  return { id: String(item.anilistId), attributes: {
    canonicalTitle: String(item.title || "Anime"), titles: { en: String(item.title || "Anime") },
    posterImage: { small: poster, medium: poster, large: poster }, startDate: item.year ? String(item.year) : "",
    subtype: item.format || "Series", synopsis: String(item.synopsis || ""), ageRating: item.rating || "",
    episodeCount: item.episodes?.total || 0, anilistId: Number(item.anilistId), malId: item.malId || null
  }};
}
function episode(item, id) {
  const number = Number(item.number);
  if (!Number.isInteger(number) || number < 1) return null;
  const safe = (v) => { try { const u = new URL(v); return u.protocol === "https:" && u.hostname === "ani.pm" && u.pathname.startsWith("/embed/") ? u.href : ""; } catch { return ""; } };
  return { id: String(number), attributes: {
    number, canonicalTitle: String(item.title || "Episode " + number),
    length: item.runtimeSeconds ? Math.round(item.runtimeSeconds / 60) : null, airDate: item.aired || "",
    available: { sub: item.available?.sub === true, dub: item.available?.dub === true },
    embed: { sub: safe(item.embed?.sub), dub: safe(item.embed?.dub) }
  }};
}
export const kitsuAnimeCatalogManifest = Object.freeze({
  id: "kairo-anipm-player", name: "AniPM Anime & Player", version: "2.0.0",
  runtime: "kairo-catalog-v1", kind: "built-in", contentTypes: ["anime", "video"],
  capabilities: ["search", "browse", "episodes", "sub", "dub", "embedded-playback", "subtitles", "quality-selection", "auto-next"],
  allowedOrigins: ["https://ani.pm"],
  description: "Live anime catalogue with AniPM's embedded player, Sub/Dub, captions, adaptive quality and auto-next."
});
export const kitsuAnimeCatalog = Object.freeze({
  manifest: kitsuAnimeCatalogManifest,
  async browse({ offset = 0, signal } = {}) {
    const page = Math.floor(Math.max(0, offset) / 50) + 1;
    const data = await get("/top?range=all&limit=50&page=" + page, signal);
    const rows = Array.isArray(data) ? data : data.items || [];
    const items = rows.map(title).filter(Boolean);
    return { items, nextOffset: offset + items.length, hasMore: rows.length === 50 };
  },
  async search(term, { signal } = {}) {
    const q = String(term || "").trim().slice(0, 120);
    if (q.length < 2) return [];
    const data = await get("/titles?q=" + encodeURIComponent(q) + "&limit=30&adult=0", signal);
    return (Array.isArray(data) ? data : data.items || []).map(title).filter(Boolean);
  },
  async details(id, { signal } = {}) {
    const data = await get("/series/" + encodeURIComponent(id), signal);
    const anime = title(data);
    if (!anime) throw new Error("This title is unavailable or restricted.");
    cache.set(String(id), data);
    return { anime, watchLinks: [] };
  },
  async episodes(id, { offset = 0, signal } = {}) {
    let data = cache.get(String(id));
    if (!data) { data = await get("/series/" + encodeURIComponent(id), signal); cache.set(String(id), data); }
    const all = (Array.isArray(data.episodeList) ? data.episodeList : []).map((e) => episode(e, id)).filter(Boolean);
    const start = Math.max(0, Number(offset) || 0), items = all.slice(start, start + PAGE_SIZE);
    return { items, nextOffset: start + items.length, hasMore: start + items.length < all.length };
  }
});
export function resolveAnimeEpisodeStream(value) {
  let u; try { u = new URL(String(value || "")); } catch { throw new Error("Invalid AniPM player URL."); }
  if (u.protocol !== "https:" || u.hostname !== "ani.pm" || !u.pathname.startsWith("/embed/")) throw new Error("Only official AniPM embeds are supported.");
  return { url: u.href, streamType: "embed", subtitles: [], mediaNote: "Official AniPM adaptive streaming player." };
}
