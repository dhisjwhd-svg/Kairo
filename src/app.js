import { ModuleRegistry } from "./core/registry.js";
import { loadState, saveState, toggleFavourite, writeProgress, isFavourite } from "./core/storage.js";
import { orbitModule } from "./modules/orbit.js";
import { kitsuAnimeCatalog, resolveAnimeEpisodeStream } from "./modules/kitsu-anime-catalog.js";

const app = document.querySelector("#app");
const registry = new ModuleRegistry();
registry.register(orbitModule);

let state = loadState();
if (!state.enabledModules.includes("kairo-kitsu-catalog-v1")) {
  state.enabledModules = state.enabledModules.filter((id) => id !== "anipm-v1");
  state.enabledModules.push("kairo-kitsu-catalog-v1");
  saveState(state);
}
let page = "home";
let query = "";
let selectedSeries = null;
let currentPlayback = null;
let localObjectUrl = null;
let toastTimer = null;
let anipmResults = [];
let anipmBrowseOffset = 0;
let anipmBrowseHasMore = true;
let anipmLoading = false;
let anipmError = "";
let selectedAniPmAnime = null;
let anipmEpisodes = [];
let anipmEpisodeOffset = 0;
let anipmHasMoreEpisodes = false;
let anipmEpisodesLoading = false;
let anipmWatchLinks = [];
let anipmSearchController = null;
let anipmDetailController = null;

const navItems = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "discover", label: "Discover", icon: "⌕" },
  { id: "library", label: "Library", icon: "▤" },
  { id: "sources", label: "Sources", icon: "◈" },
  { id: "settings", label: "Settings", icon: "⚙" }
];

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function activeAdapters() {
  return registry.list()
    .filter((manifest) => !state.disabledSources.includes(manifest.id))
    .map((manifest) => registry.get(manifest.id))
    .filter(Boolean);
}

function findSeries(sourceId, seriesId) {
  const adapter = registry.get(sourceId);
  if (!adapter) return null;
  return adapter.details(seriesId);
}

function getAllResults(term = "") {
  return activeAdapters().flatMap((adapter) => adapter.search(term));
}

function getProgressRecords() {
  return Object.values(state.progress || {}).filter((record) => !record.completed && record.seconds > 0);
}

function posterClass(poster) {
  return poster === "pink" ? "pink" : poster === "blue" ? "blue" : poster === "gold" ? "gold" : "";
}

function mediaCard(item) {
  const adapter = registry.get(item.sourceId);
  const fav = isFavourite(state, item.sourceId, item.id);
  const progress = Object.values(state.progress).find((record) => record.sourceId === item.sourceId && record.seriesId === item.id && !record.completed);
  const pct = progress && progress.duration ? Math.min(100, Math.round(progress.seconds / progress.duration * 100)) : 0;
  return '<article class="media-card">' +
    '<div class="poster ' + posterClass(item.poster) + '"><div><div class="poster-label">' + escapeHTML(adapter ? adapter.manifest.name : "Source") + '</div><div class="poster-title">' + escapeHTML(item.title) + '</div></div></div>' +
    '<div class="card-body"><h3 class="card-title">' + escapeHTML(item.title) + '</h3>' +
    '<p class="card-sub">' + escapeHTML(item.subtitle || item.status || "") + '</p>' +
    '<div class="card-foot"><span class="tag">' + escapeHTML(item.year || "Catalogue") + '</span>' +
    '<button class="button small outline" data-action="details" data-source="' + escapeHTML(item.sourceId) + '" data-series="' + escapeHTML(item.id) + '">Open</button></div>' +
    (progress ? '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' : '') +
    '</div></article>';
}

function emptyState(icon, title, copy, actionLabel, action) {
  return '<div class="empty-state"><div class="empty-icon">' + icon + '</div><h3>' + escapeHTML(title) + '</h3><p>' + escapeHTML(copy) + '</p>' +
    (actionLabel ? '<button class="button small" data-action="' + action + '">' + escapeHTML(actionLabel) + '</button>' : '') + '</div>';
}

function renderHome() {
  const progress = getProgressRecords().slice(0, 4);
  const results = getAllResults("").slice(0, 4);
  const continueCards = progress.map((record) => {
    const details = findSeries(record.sourceId, record.seriesId);
    if (!details) return "";
    const adapter = registry.get(record.sourceId);
    return '<article class="media-card"><div class="poster ' + posterClass(details.poster) + '"><div><div class="poster-label">Continue watching</div><div class="poster-title">' + escapeHTML(details.title) + '</div></div></div><div class="card-body"><h3 class="card-title">' + escapeHTML(record.episodeTitle || "Continue episode") + '</h3><p class="card-sub">' + escapeHTML(adapter.manifest.name) + ' · ' + Math.floor(record.seconds) + 's watched</p><div class="card-foot"><span class="tag">In progress</span><button class="button small" data-action="resume" data-source="' + escapeHTML(record.sourceId) + '" data-series="' + escapeHTML(record.seriesId) + '" data-episode="' + escapeHTML(record.episodeId) + '" data-edition="' + escapeHTML(record.edition || "Original") + '">Resume</button></div></div></article>';
  }).join("");
  return '<section class="hero"><div class="hero-copy"><div class="hero-kicker">A little space for your stories</div><h1>Your next watch starts here.</h1><p>Discover from your sources, keep your favourites close and pick up where you left off. Your library stays yours.</p><div class="hero-actions"><button class="button light" data-action="go-discover">Explore catalogue <span>↗</span></button><button class="button ghost" data-action="go-sources">Manage sources</button></div></div></section>' +
    '<section class="section"><div class="section-head"><div><h2>Continue watching</h2><p>Your progress, saved on this device.</p></div><button class="text-button" data-action="go-library">View library ↗</button></div>' +
    (continueCards ? '<div class="grid">' + continueCards + '</div>' : emptyState("◷", "Nothing in progress yet", "Start a demo episode or open a local video to try the player.", "Browse catalogue", "go-discover")) + '</section>' +
    '<section class="section"><div class="section-head"><div><h2>From your sources</h2><p>Available catalogue entries.</p></div><button class="text-button" data-action="go-discover">Discover all ↗</button></div>' +
    (results.length ? '<div class="grid">' + results.map(mediaCard).join("") + '</div>' : emptyState("◈", "No active sources", "Enable a source to start browsing.", "Open sources", "go-sources")) + '</section>' +
    (isAnimeCatalogEnabled() ? '<section class="section anipm-section"><div class="section-head"><div><h2>Popular anime</h2><p>Preloaded from Kitsu · catalogue metadata</p></div><button class="text-button" data-action="go-discover">Browse all ↗</button></div>' +
    (anipmLoading && !anipmResults.length ? '<div class="notice">Loading anime titles and covers…</div>' : (anipmResults.length ? '<div class="anime-results">' + anipmResults.slice(0,6).map((item) => { const image=item.attributes?.posterImage?.small || ""; const title=item.attributes?.canonicalTitle || item.attributes?.titles?.en || "Untitled anime"; return '<button class="anime-result" data-action="open-anipm-anime" data-anime-id="' + escapeHTML(item.id) + '">' + (image ? '<img src="' + escapeHTML(image) + '" alt="" loading="lazy">' : '<span class="anime-placeholder">K.</span>') + '<span class="anime-result-copy"><strong>' + escapeHTML(title) + '</strong><small>' + escapeHTML(item.attributes?.subtype || "Anime") + ' · ' + escapeHTML(item.attributes?.startDate?.slice(0,4) || "Year unknown") + '</small></span><span class="anime-result-arrow">↗</span></button>'; }).join("") + '</div>' : '<div class="notice">Anime catalogue is loading or unavailable. Open Discover to retry.</div>')) + '</section>' : '');
}

function renderAniPmResults() {
  if (!isAnimeCatalogEnabled()) return "";
  const cards = anipmResults.map((item) => {
    const image = item.attributes?.posterImage?.small || item.attributes?.posterImage?.medium || "";
    const safeImage = /^https:\/\/media\.kitsu\.io\//i.test(image) ? image : "";
    const title = item.attributes?.canonicalTitle || item.attributes?.titles?.en || "Untitled anime";
    const rating = item.attributes?.ageRating || "Unrated";
    return '<button class="anime-result" data-action="open-anipm-anime" data-anime-id="' + escapeHTML(item.id) + '">' +
      (safeImage ? '<img src="' + escapeHTML(safeImage) + '" alt="" loading="lazy">' : '<span class="anime-placeholder">K.</span>') +
      '<span class="anime-result-copy"><strong>' + escapeHTML(title) + '</strong><small>' + escapeHTML(item.attributes?.subtype || "Anime") + ' · ' + escapeHTML(item.attributes?.startDate?.slice(0, 4) || "Year unknown") + ' · ' + escapeHTML(rating) + '</small><small>' + escapeHTML(item.attributes?.episodeCount ? item.attributes.episodeCount + " episodes" : "Episode count unavailable") + '</small></span><span class="anime-result-arrow">↗</span></button>';
  }).join("");
  return '<section class="section anipm-section"><div class="section-head"><div><h2>Kitsu Anime Catalogue</h2><p>Kairo catalogue module · metadata only</p></div><span class="tag">Enabled</span></div>' +
    (anipmLoading ? '<div class="notice">Searching the anime catalogue…</div>' : '') +
    (anipmError ? '<div class="notice error">' + escapeHTML(anipmError) + '</div>' : '') +
    (cards ? '<div class="anime-results">' + cards + '</div>' : (!anipmLoading && query ? '<div class="notice">No matching titles found. Try another search.</div>' : '<div class="notice">Loading popular anime catalogue…</div>')) +
    (!query && anipmBrowseHasMore ? '<button class="button small outline" data-action="load-more-anime" style="margin-top:14px">Load more anime</button>' : '') +
    '</section>';
}


function getAnimeStream(animeId, episodeId) {
  try { const all = JSON.parse(localStorage.getItem("kairo.anime.streams.v1") || "{}"); return typeof all[animeId + ":" + episodeId] === "string" ? all[animeId + ":" + episodeId] : ""; } catch { return ""; }
}
function saveAnimeStream(animeId, episodeId, url) {
  let all = {}; try { all = JSON.parse(localStorage.getItem("kairo.anime.streams.v1") || "{}"); } catch {}
  all[animeId + ":" + episodeId] = url; localStorage.setItem("kairo.anime.streams.v1", JSON.stringify(all));
}
\nfunction renderAniPmDetails() {
  if (!selectedAniPmAnime) return "";
  const attrs = selectedAniPmAnime.attributes || {};
  const title = attrs.canonicalTitle || attrs.titles?.en || "Anime";
  const episodes = anipmEpisodes.map((episode) => {
    const a = episode.attributes || {}, available = a.available || {}, embed = a.embed || {};
    const buttons = (available.sub && embed.sub ? '<button class="button small" data-action="play-anime-episode" data-language="sub" data-episode-id="' + escapeHTML(episode.id) + '">▶ Sub</button>' : '') +
      (available.dub && embed.dub ? '<button class="button small outline" data-action="play-anime-episode" data-language="dub" data-episode-id="' + escapeHTML(episode.id) + '">Dub</button>' : '');
    return '<div class="episode-row"><div class="episode-meta"><div class="episode-number">EPISODE ' + escapeHTML(a.number ?? "—") + '</div><div class="episode-name">' + escapeHTML(a.canonicalTitle || "Episode") + '</div><div class="source-status">' + (a.length ? escapeHTML(a.length) + ' min' : 'Runtime unavailable') + '</div></div><div class="episode-side">' + (buttons || '<span class="tag">Not available</span>') + '</div></div>';
  }).join("");
  const links = anipmWatchLinks.map((link) => {
    const a = link.attributes || {};
    let url = "";
    try { const parsed = new URL(a.url || ""); if (parsed.protocol === "https:") url = parsed.href; } catch {}
    if (!url) return "";
    return '<a class="button small outline" href="' + escapeHTML(url) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(a.siteName || a.name || "Official streaming service") + ' ↗</a>';
  }).join("");
  const poster = attrs.posterImage?.large || attrs.posterImage?.medium || "";
  const safePoster = /^https:\/\/media\.kitsu\.io\//i.test(poster) ? poster : "";
  return '<section class="section anipm-section"><div class="section-head"><button class="text-button" data-action="back-anipm">← Back to results</button><span class="tag">AniPM · LIVE PLAYER</span></div>' +
    '<div class="anipm-detail">' + (safePoster ? '<img src="' + escapeHTML(safePoster) + '" alt="" loading="lazy">' : '') +
    '<div><div class="eyebrow">AniPM catalogue · integrated playback</div><h2>' + escapeHTML(title) + '</h2><p>' + escapeHTML(attrs.synopsis || attrs.description || "No synopsis is available.") + '</p><div class="source-status">' + escapeHTML(attrs.ageRating || "Unrated") + ' · ' + escapeHTML(attrs.subtype || "Anime") + ' · ' + escapeHTML(attrs.episodeCount || "Unknown") + ' episodes</div></div></div>' +
    '<div class="section-head" style="margin-top:22px"><div><h2>Episodes</h2><p>Play available episodes instantly in Kairo. Subtitles, quality, Sub/Dub and auto-next are built into the player.</p></div></div>' +
    (anipmError ? '<div class="notice error">' + escapeHTML(anipmError) + '</div>' : '') +
    (anipmEpisodesLoading ? '<div class="notice">Loading episodes…</div>' : '') +
    (episodes ? '<div class="episode-list">' + episodes + '</div>' : '<div class="notice">No episode entries are currently listed for this title.</div>') +
    (anipmHasMoreEpisodes ? '<button class="button small outline" data-action="load-more-anipm-episodes" style="margin-top:12px">Load more episodes</button>' : '') +
    '<div class="section-head" style="margin-top:24px"><div><h2>Watch options</h2><p>Open a streaming service and search this title. Availability depends on your region and subscription.</p></div></div><div class="provider-links">' + (links || animeServiceLinks(title).map((service) => '<a class="button small outline" href="' + escapeHTML(service.url) + '" target="_blank" rel="noopener noreferrer">Find on ' + escapeHTML(service.name) + ' ↗</a>').join("")) + '</div><div class="notice" style="margin-top:14px">Playback is provided by AniPM’s official embedded player. Availability varies by title and episode.</div>' +
    '</section>';
}

function renderDiscover() {
  const results = getAllResults(query);
  return '<div class="page-heading"><div><div class="eyebrow">Find something to watch</div><h1>Discover</h1><p>Search the catalogues provided by your active source adapters.</p></div></div>' +
    '<form id="discover-form" class="search-wrap discover-search" style="width:100%;max-width:520px;margin-bottom:22px"><span class="search-symbol">⌕</span><input id="discover-query" aria-label="Search catalogue" value="' + escapeHTML(query) + '" placeholder="Search titles or keywords…"><button class="button small" type="submit">Search</button></form>' +
    (results.length ? '<div class="grid">' + results.map(mediaCard).join("") + '</div>' : (isAnimeCatalogEnabled() ? "" : emptyState("⌕", query ? "No matches found" : "No active sources", query ? "Try a different title or clear your search." : "Enable a source in Sources to browse its catalogue.", query ? "Clear search" : "Manage sources", query ? "clear-search" : "go-sources"))) +
    (selectedAniPmAnime ? renderAniPmDetails() : renderAniPmResults());
}

function renderDetails() {
  if (!selectedSeries) return renderDiscover();
  const adapter = registry.get(selectedSeries.sourceId);
  if (!adapter) return renderDiscover();
  const details = adapter.details(selectedSeries.seriesId);
  const episodes = adapter.episodes(selectedSeries.seriesId);
  const fav = isFavourite(state, selectedSeries.sourceId, selectedSeries.seriesId);
  return '<div class="page-heading"><button class="text-button" data-action="back-discover">← Back to discover</button></div>' +
    '<section class="details-hero"><div class="eyebrow" style="color:#d6c8f0">' + escapeHTML(adapter.manifest.name) + ' · ' + escapeHTML(details.year) + '</div><h1>' + escapeHTML(details.title) + '</h1><p>' + escapeHTML(details.description) + '</p><div class="details-actions">' +
    '<button class="button light" data-action="play-first" data-source="' + escapeHTML(selectedSeries.sourceId) + '" data-series="' + escapeHTML(selectedSeries.seriesId) + '">▶ Play first episode</button>' +
    '<button class="button ghost" data-action="favourite" data-source="' + escapeHTML(selectedSeries.sourceId) + '" data-series="' + escapeHTML(selectedSeries.seriesId) + '">' + (fav ? "♥ Saved to library" : "♡ Add to favourites") + '</button></div></section>' +
    '<section class="section"><div class="section-head"><div><h2>Episodes</h2><p>' + episodes.length + ' entries · specials stay separate.</p></div></div><div class="episode-list">' +
    episodes.map((episode) => '<div class="episode-row"><div class="episode-meta"><div class="episode-number">' + escapeHTML(episode.type === "special" ? "SPECIAL" : "EPISODE") + ' ' + escapeHTML(episode.number) + '</div><div class="episode-name">' + escapeHTML(episode.title) + '</div></div><div class="episode-side">' +
      (episode.subAvailable ? '<span class="tag">CC</span>' : '') +
      '<button class="button small" data-action="play-episode" data-source="' + escapeHTML(selectedSeries.sourceId) + '" data-series="' + escapeHTML(selectedSeries.seriesId) + '" data-episode="' + escapeHTML(episode.id) + '">Play</button></div></div>').join("") +
    '</div></section>';
}

function renderLibrary() {
  const favourites = state.favourites.map((key) => {
    const split = key.indexOf(":");
    const sourceId = key.slice(0, split);
    const seriesId = key.slice(split + 1);
    const details = findSeries(sourceId, seriesId);
    return details ? { ...details, id: seriesId, sourceId } : null;
  }).filter(Boolean);
  const progress = getProgressRecords().map((record) => {
    const details = findSeries(record.sourceId, record.seriesId);
    return details ? { ...details, id: record.seriesId, sourceId: record.sourceId } : null;
  }).filter(Boolean);
  return '<div class="page-heading"><div><div class="eyebrow">Your personal collection</div><h1>Library</h1><p>Favourites and in-progress titles are stored locally on this device.</p></div></div>' +
    '<section class="section"><div class="section-head"><h2>Favourites</h2></div>' +
    (favourites.length ? '<div class="grid">' + favourites.map(mediaCard).join("") + '</div>' : emptyState("♡", "No favourites yet", "Save a title from its details page and it will appear here.", "Discover titles", "go-discover")) + '</section>' +
    '<section class="section"><div class="section-head"><h2>In progress</h2></div>' +
    (progress.length ? '<div class="grid">' + [...new Map(progress.map((item) => [item.sourceId + ":" + item.id, item])).values()].map(mediaCard).join("") + '</div>' : emptyState("◷", "No active progress", "Your unfinished episodes will show up here.", "Browse catalogue", "go-discover")) + '</section>';
}

function isAnimeCatalogEnabled() {
  return state.enabledModules.includes("kairo-kitsu-catalog-v1") || state.enabledModules.includes("anipm-v1");
}

function isAniPmModule(module) {
  const identity = Number(module?.identityNumber ?? module?.moduleIdentityNumber);
  const id = String(module?.id || module?.moduleId || "").toLowerCase();
  const name = String(module?.name || "").toLowerCase().replace(/[^a-z]/g, "");
  return identity === 84 || id.includes("anipm") || name === "anipm";
}

function animeServiceLinks(title) {
  const q = encodeURIComponent(title);
  return [
    { name: "Crunchyroll", url: "https://www.crunchyroll.com/search?q=" + q },
    { name: "Netflix", url: "https://www.netflix.com/search?q=" + q },
    { name: "Hulu", url: "https://www.hulu.com/search?q=" + q },
    { name: "Prime Video", url: "https://www.primevideo.com/search/ref=atv_nb_sr?phrase=" + q }
  ];
}

function renderSources() {
  const builtIn = registry.list().map((manifest) => {
    const disabled = state.disabledSources.includes(manifest.id);
    return '<div class="source-card"><div class="source-row"><div class="source-identity"><div class="source-mark">SL</div><div><h3>' + escapeHTML(manifest.name) + '</h3><p>' + escapeHTML(manifest.description) + '</p><div class="source-status">' + escapeHTML(manifest.version) + ' · ' + (disabled ? "Disabled" : "Active") + ' · Built-in adapter</div></div></div><button class="button small ' + (disabled ? "" : "outline") + '" data-action="toggle-source" data-source="' + escapeHTML(manifest.id) + '">' + (disabled ? "Enable" : "Disable") + '</button></div></div>';
  }).join("");
  const imported = state.importedManifests.map((manifest, index) => '<div class="source-card"><div class="source-row"><div class="source-identity"><div class="source-mark">M</div><div><h3>' + escapeHTML(manifest.name) + '</h3><p>' + escapeHTML(manifest.description || "Imported module metadata.") + '</p><div class="source-status">' + escapeHTML(manifest.id) + ' · ' + escapeHTML(manifest.version) + ' · Metadata only; no adapter installed</div></div></div><button class="button small danger" data-action="remove-manifest" data-index="' + index + '">Remove</button></div></div>').join("");
  const repositories = state.importedRepositories.map((repository, index) => '<div class="source-card"><div class="source-row"><div class="source-identity"><div class="source-mark">GH</div><div><h3>' + escapeHTML(repository.name) + '</h3><p>' + escapeHTML(repository.fullName) + ' · ' + repository.modules.length + ' catalogue packages</p><div class="source-status">Repository catalogue imported · refreshed ' + escapeHTML(new Date(repository.importedAt).toLocaleString()) + '</div></div></div><button class="button small danger" data-action="remove-repository" data-index="' + index + '">Remove</button></div><div class="repo-module-list">' + repository.modules.map((module) => '<div class="repo-module"><div><strong>' + escapeHTML(module.name) + '</strong><div class="source-status">' + escapeHTML(module.presentation?.category || module.contentType || "Module") + (module.identityNumber || (isAniPmModule(module) ? 84 : null) ? ' · Identity #' + escapeHTML(module.identityNumber || 84) : '') + ' · ' + escapeHTML(module.version || "Unknown version") + ' · ' + escapeHTML(module.language || module.presentation?.language || "Language unspecified") + '</div><div class="source-status">' + (isAniPmModule(module) ? "AniPM #84 catalogue bridge · metadata supported" : "Synthetiq Player binary · not a Kairo web adapter") + '</div></div>' + (isAniPmModule(module) ? '<button class="button small ' + (isAnimeCatalogEnabled() ? "outline" : "") + '" data-action="toggle-module" data-module="kairo-kitsu-catalog-v1">' + (isAnimeCatalogEnabled() ? "Disable catalogue" : "Enable catalogue") + '</button>' : '') + '<a class="button small outline" href="' + escapeHTML(module.packageUrl) + '" target="_blank" rel="noopener noreferrer">View package ↗</a></div>').join("") + '</div></div>').join("");
  const animeCatalog = '<div class="source-card"><div class="source-row"><div class="source-identity"><div class="source-mark">KA</div><div><h3>' + escapeHTML(kitsuAnimeCatalog.manifest.name) + '</h3><p>' + escapeHTML(kitsuAnimeCatalog.manifest.description) + '</p><div class="source-status">' + escapeHTML(kitsuAnimeCatalog.manifest.version) + ' · Built-in Kairo catalogue module · Kitsu API</div></div></div><button class="button small ' + (isAnimeCatalogEnabled() ? 'outline' : '') + '" data-action="toggle-module" data-module="kairo-kitsu-catalog-v1">' + (isAnimeCatalogEnabled() ? 'Disable catalogue' : 'Enable catalogue') + '</button></div></div>';
  return '<div class="page-heading"><div><div class="eyebrow">Modular by design</div><h1>Sources</h1><p>Each source has a defined identity, capabilities and permissions.</p></div></div>' +
    '<section class="section"><div class="section-head"><h2>Kairo catalogue modules</h2><span class="tag">Built in</span></div><div style="display:grid;gap:10px">' + animeCatalog + '</div></section>' +
    '<section class="section"><div class="section-head"><h2>Import a GitHub module repository</h2></div><div class="form-card"><h3>Repository URL</h3><p>Paste a public GitHub repository URL. Kairo will read its repository.json catalogue and list the published packages here.</p><label class="form-label" for="repository-url">GitHub repository</label><input class="text-input" id="repository-url" type="url" placeholder="https://github.com/owner/repository" value="https://github.com/kas021/Synthetiq-Modules"><div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap"><button class="button small" data-action="import-repository">Import repository</button><span class="card-sub" style="margin:0">Catalogue import · package runtime compatibility is checked separately</span></div><div id="repository-feedback" aria-live="polite"></div></div></section>' +
    '<section class="section"><div class="section-head"><h2>Installed adapters</h2><span class="tag">' + registry.list().length + ' registered</span></div><div style="display:grid;gap:10px">' + builtIn + '</div></section>' +
    '<section class="section"><div class="section-head"><h2>Import module metadata</h2></div><div class="form-card"><h3>Inspect a Kairo manifest</h3><p>Paste a JSON manifest to validate and save its metadata. For safety, Kairo never executes JavaScript downloaded from a module or website. A compatible adapter must be reviewed and added to the app.</p>' +
    '<label class="form-label" for="manifest-input">Module manifest (JSON)</label><textarea class="text-area" id="manifest-input" placeholder=\'{"id":"my-source","name":"My Source","version":"1.0.0","runtime":"kairo-adapter-v1","allowedOrigins":["https://example.com"]}\'></textarea>' +
    '<div style="display:flex;gap:10px;align-items:center;margin-top:12px;flex-wrap:wrap"><button class="button small" data-action="import-manifest">Validate and save</button><span class="card-sub" style="margin:0">Metadata import only · no remote code execution</span></div><div id="manifest-feedback" aria-live="polite"></div></div></section>' +
    (repositories.length ? '<section class="section"><div class="section-head"><h2>Imported GitHub repositories</h2></div><div style="display:grid;gap:12px">' + repositories + '</div></section>' : '') +
    (imported.length ? '<section class="section"><div class="section-head"><h2>Imported metadata</h2></div><div style="display:grid;gap:10px">' + imported + '</div></section>' : '');
}

function renderSettings() {
  return '<div class="page-heading"><div><div class="eyebrow">Your app, your device</div><h1>Settings</h1><p>Manage local data and test playback with a file already on your device.</p></div></div>' +
    '<section class="section"><div class="setting-card"><h3>Play a local video</h3><p>Choose a video stored on this device. Kairo plays it locally; the file is not uploaded.</p><label class="form-label" for="local-video">Choose video file</label><input class="text-input" id="local-video" type="file" accept="video/*"></div></section>' +
    '<section class="section"><div class="setting-card"><h3>Local library data</h3><p>Favourites, source preferences and watch progress are stored in this browser only.</p><div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button class="button small outline" data-action="export-data">Export backup</button><button class="button small danger" data-action="clear-data">Clear local data</button></div></div></section>' +
    '<section class="section"><div class="notice">Kairo is currently a browser prototype. It does not provide accounts, cloud sync, downloads or a universal provider bypass. Every future source needs its own documented interface, permission review and playback test.</div></section>';
}

function renderPlayer() {
  if (!currentPlayback) return "";
  const item = currentPlayback;
  const media = item.embed
    ? '<iframe src="' + escapeHTML(item.embed) + '" title="' + escapeHTML(item.title) + '" allow="autoplay; fullscreen; picture-in-picture; encrypted-media; screen-wake-lock" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" style="display:block;width:100%;aspect-ratio:16/9;border:0;background:#08080b"></iframe>'
    : '<video id="kairo-video" controls playsinline preload="metadata" crossorigin="anonymous"></video>';
  return '<div class="player-backdrop" role="dialog" aria-modal="true" aria-label="Video player"><div class="player-window"><div class="player-top"><div><div class="player-title">' + escapeHTML(item.title) + '</div><div class="player-caption">' + escapeHTML(item.subtitle || "Local video") + '</div></div><button class="player-close" data-action="close-player" aria-label="Close player">✕</button></div><div class="video-stage">' + media + '</div>' + (item.embed ? '<div class="player-controls"><span class="player-caption">' + escapeHTML(item.mediaNote) + '</span><span class="player-caption">Subtitles · Quality · Auto-next inside player</span></div>' : '<div class="player-controls"><span class="player-caption">' + escapeHTML(item.mediaNote || "Playing from a local file on this device.") + '</span><label for="playback-speed">Speed<select id="playback-speed"><option value="1">1×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="1.75">1.75×</option><option value="2">2×</option></select></label></div>') + '</div></div>';
}

function render() {
  const screen = page === "details" ? renderAniPmDetails() : renderAniPmResults();
  app.innerHTML = '<main class="catalog-page"><header class="catalog-header"><div class="catalog-brand">kairo<span>.</span></div><div class="catalog-caption">ANIME LIBRARY</div></header><section class="catalog-content">' +
    (page === "details" && selectedAniPmAnime ? screen : '<div class="catalog-intro"><h1>Anime, ready when you are.</h1><p>A quiet little space for your next watch.</p></div>' + screen) +
    '</section></main>' + renderPlayer();
  mountPlayer();
}

function notify(message) {
  document.querySelector(".toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.remove(), 3000);
}

function openDetails(sourceId, seriesId) {
  selectedSeries = { sourceId, seriesId };
  page = "details";
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function startPlayback(sourceId, seriesId, episodeId, edition = "Original") {
  try {
    const adapter = registry.get(sourceId);
    if (!adapter || state.disabledSources.includes(sourceId)) throw new Error("Enable this source before playing.");
    const details = adapter.details(seriesId);
    const episode = adapter.episodes(seriesId).find((entry) => entry.id === episodeId);
    if (!episode) throw new Error("The selected episode is unavailable.");
    const resolved = await adapter.resolve(episodeId, edition);
    if (!resolved || !resolved.url || !/^https:\/\//i.test(resolved.url)) throw new Error("The source did not return a valid HTTPS media URL.");
    currentPlayback = {
      sourceId, seriesId, episodeId, edition,
      title: details.title + " · " + episode.number + " — " + episode.title,
      subtitle: adapter.manifest.name + " · " + edition,
      mediaNote: resolved.mediaNote || "Resolved by the selected source adapter.",
      url: resolved.url,
      subtitles: resolved.subtitles || [],
      local: false
    };
    render();
  } catch (error) {
    notify(error.message || "Playback could not be started.");
  }
}

function mountPlayer() {
  const video = document.querySelector("#kairo-video");
  if (!video || !currentPlayback || currentPlayback.embed) return;
  const playback = currentPlayback;
  video.src = playback.url;
  (playback.subtitles || []).forEach((track, index) => {
    const node = document.createElement("track");
    node.kind = "subtitles";
    node.label = track.label || track.language;
    node.srclang = track.language || "en";
    node.src = track.src;
    if (index === 0) node.default = true;
    video.appendChild(node);
  });
  const speed = document.querySelector("#playback-speed");
  speed?.addEventListener("change", () => { video.playbackRate = Number(speed.value) || 1; });
  if (!playback.local && playback.sourceId) {
    const saved = state.progress[playback.sourceId + ":" + playback.episodeId];
    video.addEventListener("loadedmetadata", () => {
      if (saved && saved.seconds > 0 && saved.seconds < video.duration - 3) video.currentTime = saved.seconds;
      video.play().catch(() => {});
    }, { once: true });
    let lastWrite = 0;
    const save = (completed = false) => {
      if (!Number.isFinite(video.currentTime)) return;
      writeProgress(state, {
        sourceId: playback.sourceId,
        seriesId: playback.seriesId,
        episodeId: playback.episodeId,
        edition: playback.edition,
        seriesTitle: playback.title.split(" · ")[0],
        episodeTitle: playback.title,
        seconds: completed ? 0 : video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        completed
      });
    };
    video.addEventListener("timeupdate", () => {
      if (video.currentTime - lastWrite >= 5) {
        lastWrite = video.currentTime;
        save(false);
      }
    });
    video.addEventListener("pause", () => save(false));
    video.addEventListener("ended", () => save(true));
  } else {
    video.play().catch(() => {});
  }
}

function closePlayer() {
  if (currentPlayback && !currentPlayback.local) {
    const video = document.querySelector("#kairo-video");
    if (video && Number.isFinite(video.currentTime)) {
      writeProgress(state, {
        sourceId: currentPlayback.sourceId,
        seriesId: currentPlayback.seriesId,
        episodeId: currentPlayback.episodeId,
        edition: currentPlayback.edition,
        seriesTitle: currentPlayback.title.split(" · ")[0],
        episodeTitle: currentPlayback.title,
        seconds: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        completed: video.ended
      });
    }
  }
  document.querySelector("#kairo-video")?.pause();
  currentPlayback = null;
  if (localObjectUrl) {
    URL.revokeObjectURL(localObjectUrl);
    localObjectUrl = null;
  }
  render();
}

app.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "navigate") { page = button.dataset.page; selectedSeries = null; selectedAniPmAnime = null; render(); }
  if (action === "go-discover") { page = "discover"; selectedSeries = null; selectedAniPmAnime = null; render(); }
  if (action === "go-library") { page = "library"; render(); }
  if (action === "go-sources") { page = "sources"; render(); }
  if (action === "go-settings") { page = "settings"; render(); }
  if (action === "details") openDetails(button.dataset.source, button.dataset.series);
  if (action === "back-discover") { page = "discover"; selectedSeries = null; render(); }
  if (action === "favourite") {
    const added = toggleFavourite(state, button.dataset.source, button.dataset.series);
    render();
    notify(added ? "Added to your library." : "Removed from your library.");
  }
  if (action === "play-first") {
    const adapter = registry.get(button.dataset.source);
    const first = adapter?.episodes(button.dataset.series)[0];
    if (first) startPlayback(button.dataset.source, button.dataset.series, first.id, first.editions[0]);
  }
  if (action === "play-episode") {
    const adapter = registry.get(button.dataset.source);
    const episode = adapter?.episodes(button.dataset.series).find((entry) => entry.id === button.dataset.episode);
    if (episode) startPlayback(button.dataset.source, button.dataset.series, episode.id, episode.editions[0]);
  }
  if (action === "resume") startPlayback(button.dataset.source, button.dataset.series, button.dataset.episode, button.dataset.edition);
  if (action === "close-player") closePlayer();
  if (action === "toggle-module") {
    const id = button.dataset.module;
    if (id === "anipm-v1" || id === "kairo-kitsu-catalog-v1") {
      const enabled = isAnimeCatalogEnabled();
      state.enabledModules = state.enabledModules.filter((item) => item !== "anipm-v1" && item !== "kairo-kitsu-catalog-v1");
      if (!enabled) state.enabledModules.push("kairo-kitsu-catalog-v1");
      anipmSearchController?.abort(); anipmDetailController?.abort();
      selectedAniPmAnime = null; anipmResults = []; anipmEpisodes = []; anipmWatchLinks = []; anipmError = "";
      saveState(state); render();
      if (!enabled) loadPopularAnime(true);
      notify(!enabled ? "Kitsu anime catalogue enabled. Popular anime are loading." : "Anime catalogue disabled.");
    }
  }

  if (action === "set-anime-stream") {
    const episode = anipmEpisodes.find((item) => item.id === button.dataset.episodeId);
    if (!episode || !selectedAniPmAnime) return;
    const value = prompt("Paste a direct HTTPS MP4, WebM or HLS (.m3u8) URL you are authorized to watch:", getAnimeStream(selectedAniPmAnime.id, episode.id));
    if (value === null) return;
    try { const stream = resolveAnimeEpisodeStream(value); saveAnimeStream(selectedAniPmAnime.id, episode.id, stream.url); render(); notify("Episode source saved on this device."); }
    catch (error) { notify(error.message); }
  }
  if (action === "play-anime-episode") {
    const episode = anipmEpisodes.find((item) => item.id === button.dataset.episodeId);
    if (!episode || !selectedAniPmAnime) return;
    const a = episode.attributes || {}, language = button.dataset.language === "dub" ? "dub" : "sub";
    const embed = a.embed?.[language];
    if (!embed) { notify("That audio version is not available for this episode."); return; }
    try {
      const player = resolveAnimeEpisodeStream(embed), title = selectedAniPmAnime.attributes?.canonicalTitle || "Anime";
      currentPlayback = { title: title + " · Episode " + a.number, subtitle: language.toUpperCase() + " · " + (a.canonicalTitle || "Episode"), mediaNote: player.mediaNote, embed: player.url + "?autoplay=0&autonext=1&autoskip=1&episodes=1&api=1", local: false, sourceId: "kairo-anipm", seriesId: selectedAniPmAnime.id, episodeId: episode.id, edition: language.toUpperCase() };
      render();
    } catch (error) { notify(error.message); }
  }
  if (action === "open-anipm-anime") openAniPmAnime(button.dataset.animeId);
  if (action === "back-anipm") { selectedAniPmAnime = null; anipmEpisodes = []; anipmWatchLinks = []; render(); }
  if (action === "load-more-anipm-episodes") loadMoreAniPmEpisodes();
  if (action === "load-more-anime") loadPopularAnime(false);
  if (action === "toggle-source") {
    const id = button.dataset.source;
    state.disabledSources = state.disabledSources.includes(id) ? state.disabledSources.filter((item) => item !== id) : [...state.disabledSources, id];
    saveState(state); render();
  }
  if (action === "clear-search") { query = ""; render(); }
  if (action === "import-manifest") importManifest();
  if (action === "import-repository") importRepository();
  if (action === "remove-repository") {
    state.importedRepositories.splice(Number(button.dataset.index), 1);
    saveState(state); render(); notify("Repository catalogue removed.");
  }
  if (action === "remove-manifest") {
    state.importedManifests.splice(Number(button.dataset.index), 1);
    saveState(state); render(); notify("Imported metadata removed.");
  }
  if (action === "export-data") exportData();
  if (action === "clear-data") {
    if (confirm("Clear Kairo favourites, progress, imported metadata and source preferences on this device?")) {
      localStorage.removeItem("kairo.local.v1");
      state = loadState(); render(); notify("Local Kairo data cleared.");
    }
  }
});

app.addEventListener("submit", (event) => {
  if (event.target.id === "global-search" || event.target.id === "discover-form") {
    event.preventDefault();
    const input = event.target.querySelector("input");
    query = input ? input.value.trim() : "";
    page = "discover";
    selectedSeries = null;
    selectedAniPmAnime = null;
    render();
    if (isAnimeCatalogEnabled() && query) searchAniPmCatalog(query);
    else if (isAnimeCatalogEnabled()) loadPopularAnime(true);
  }
});

app.addEventListener("change", (event) => {
  if (event.target.id === "local-video" && event.target.files?.[0]) {
    const file = event.target.files[0];
    if (!file.type.startsWith("video/")) { notify("Choose a video file."); return; }
    if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
    localObjectUrl = URL.createObjectURL(file);
    currentPlayback = { title: file.name, subtitle: "Local file · not uploaded", mediaNote: "Playing a file selected from this device.", url: localObjectUrl, local: true, subtitles: [] };
    render();
  }
});

async function loadPopularAnime(reset = false) {
  if (!isAnimeCatalogEnabled() || anipmLoading) return;
  if (reset) {
    anipmBrowseOffset = 0;
    anipmBrowseHasMore = true;
    try {
      const cached = JSON.parse(localStorage.getItem("kairo.anime.catalog.v1") || "[]");
      if (Array.isArray(cached) && cached.length) anipmResults = cached;
      else anipmResults = [];
    } catch { anipmResults = []; }
  }
  if (!anipmBrowseHasMore && !reset) return;
  anipmLoading = true; anipmError = ""; render();
  try {
    const result = await kitsuAnimeCatalog.browse({ offset: anipmBrowseOffset });
    anipmResults = reset ? result.items : [...anipmResults, ...result.items];
    try { localStorage.setItem("kairo.anime.catalog.v1", JSON.stringify(anipmResults)); } catch {}
    anipmBrowseOffset = result.nextOffset;
    anipmBrowseHasMore = result.hasMore;
    if (!anipmResults.length) anipmError = "The catalogue did not return any titles.";
  } catch (error) {
    anipmError = error.message || "Could not load popular anime.";
  } finally {
    anipmLoading = false; render();
  }
}

async function searchAniPmCatalog(term) {
  anipmDetailController?.abort();
  anipmSearchController?.abort();
  const controller = new AbortController();
  anipmSearchController = controller;
  anipmLoading = true; anipmError = ""; anipmResults = []; render();
  try {
    anipmResults = await kitsuAnimeCatalog.search(term, { signal: controller.signal });
    if (!anipmResults.length) anipmError = "No suitable catalogue results were returned for that search.";
  } catch (error) {
    if (!controller.signal.aborted) anipmError = error.message || "Could not reach the anime catalogue.";
  } finally {
    if (anipmSearchController === controller) {
      anipmLoading = false; anipmSearchController = null; render();
    }
  }
}

async function openAniPmAnime(id) {
  if (!isAnimeCatalogEnabled()) return;
  const anime = anipmResults.find((item) => item.id === id) || null;
  if (!anime) return;
  anipmDetailController?.abort();
  const controller = new AbortController();
  anipmDetailController = controller;
  selectedAniPmAnime = anime;
  anipmEpisodes = []; anipmEpisodeOffset = 0; anipmHasMoreEpisodes = false; anipmWatchLinks = []; anipmEpisodesLoading = true; anipmError = ""; render();
  try {
    const [episodeResult, detailResult] = await Promise.allSettled([
      kitsuAnimeCatalog.episodes(id, { offset: 0, signal: controller.signal }),
      kitsuAnimeCatalog.details(id, { signal: controller.signal })
    ]);
    if (controller.signal.aborted || anipmDetailController !== controller) return;
    if (episodeResult.status === "fulfilled") {
      anipmEpisodes = episodeResult.value.items;
      anipmEpisodeOffset = episodeResult.value.nextOffset;
      anipmHasMoreEpisodes = episodeResult.value.hasMore;
    } else {
      throw episodeResult.reason;
    }
    if (detailResult.status === "fulfilled") {
      selectedAniPmAnime = detailResult.value.anime;
      anipmWatchLinks = detailResult.value.watchLinks;
    }
  } catch (error) {
    if (!controller.signal.aborted) anipmError = error.message || "Could not load this title's episode list.";
  } finally {
    if (anipmDetailController === controller) {
      anipmEpisodesLoading = false; anipmDetailController = null; render();
    }
  }
}

async function loadMoreAniPmEpisodes() {
  if (!selectedAniPmAnime || anipmEpisodesLoading || !anipmHasMoreEpisodes) return;
  anipmEpisodesLoading = true; anipmError = ""; render();
  try {
    const result = await kitsuAnimeCatalog.episodes(selectedAniPmAnime.id, { offset: anipmEpisodeOffset });
    anipmEpisodes = [...anipmEpisodes, ...result.items];
    anipmEpisodeOffset = result.nextOffset;
    anipmHasMoreEpisodes = result.hasMore;
  } catch (error) {
    anipmError = error.message || "Could not load more episodes.";
    notify(anipmError);
  } finally {
    anipmEpisodesLoading = false; render();
  }
}

async function importRepository() {
  const feedback = document.querySelector("#repository-feedback");
  const input = document.querySelector("#repository-url");
  const showError = (message) => {
    if (feedback) feedback.innerHTML = '<div class="notice error">' + escapeHTML(message) + '</div>';
  };
  try {
    const parsed = new URL((input?.value || "").trim());
    if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") throw new Error("Use a public https://github.com/owner/repository URL.");
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length < 2) throw new Error("Enter a repository URL with an owner and repository name.");
    const owner = parts[0], name = parts[1].replace(/\.git$/i, "");
    if (!/^[a-zA-Z0-9-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(name)) throw new Error("That GitHub repository address is not valid.");
    if (feedback) feedback.innerHTML = '<div class="notice">Reading repository catalogue…</div>';
    const api = "https://api.github.com/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(name) + "/contents/repository.json";
    const response = await fetch(api, { headers: { Accept: "application/vnd.github.raw+json" } });
    if (!response.ok) throw new Error(response.status === 404 ? "No repository.json was found. This importer currently supports signed-catalogue repositories that publish that file." : "GitHub returned " + response.status + ". Check the repository is public and try again.");
    const catalogue = await response.json();
    if (!catalogue || !Array.isArray(catalogue.modules) || !catalogue.repositoryId || !catalogue.name) throw new Error("The repository.json file does not match the expected module-catalogue format.");
    const modules = catalogue.modules.filter((module) => module && typeof module.moduleId === "string" && typeof module.name === "string" && typeof module.packageUrl === "string" && /^https:\/\/github\.com\//i.test(module.packageUrl)).map((module) => ({
      id: (Number.isInteger(module.moduleIdentityNumber) && module.moduleIdentityNumber === 84) || /anipm/i.test(module.moduleId + " " + module.name) ? "anipm-v1" : module.moduleId.slice(0, 120),
      name: module.name.slice(0, 100),
      version: String(module.version || "Unknown").slice(0, 40),
      contentType: String(module.contentType || "").slice(0, 30),
      language: String(module.presentation?.language || "").slice(0, 80),
      identityNumber: Number.isInteger(module.moduleIdentityNumber) ? module.moduleIdentityNumber : null,
      moduleFamilyId: String(module.moduleFamilyId || "").slice(0, 100),
      purpose: String(module.presentation?.purpose || "").slice(0, 100),
      minAppVersion: String(module.minAppVersion || "").slice(0, 40),
      presentation: { category: String(module.presentation?.category || "").slice(0, 60), language: String(module.presentation?.language || "").slice(0, 80) },
      packageUrl: module.packageUrl
    }));
    if (!modules.length) throw new Error("The catalogue contains no supported package entries.");
    const fullName = owner + "/" + name;
    const record = { repositoryId: String(catalogue.repositoryId).slice(0, 120), name: String(catalogue.name).slice(0, 100), fullName, url: "https://github.com/" + fullName, modules, importedAt: Date.now() };
    const existing = state.importedRepositories.findIndex((item) => item.fullName.toLowerCase() === fullName.toLowerCase());
    if (existing >= 0) state.importedRepositories[existing] = record;
    else state.importedRepositories.push(record);
    saveState(state);
    render();
    notify("Imported " + modules.length + " catalogue packages. Playback compatibility is not implied.");
  } catch (error) {
    showError(error.message || "The repository could not be imported.");
  }
}

function importManifest() {
  const feedback = document.querySelector("#manifest-feedback");
  const input = document.querySelector("#manifest-input");
  try {
    const manifest = JSON.parse(input.value);
    if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw new Error("The manifest must be a JSON object.");
    if (!/^[a-z0-9][a-z0-9-]{2,63}$/.test(manifest.id || "")) throw new Error("Use a 3–64 character lowercase ID with letters, numbers or hyphens.");
    if (!manifest.name || !manifest.version) throw new Error("The name and version fields are required.");
    if (manifest.runtime !== "kairo-adapter-v1") throw new Error("This manifest does not declare the Kairo adapter contract.");
    if (!Array.isArray(manifest.allowedOrigins) || manifest.allowedOrigins.some((origin) => {
      try { return new URL(origin).protocol !== "https:"; } catch { return true; }
    })) throw new Error("Declare allowedOrigins as HTTPS origins only.");
    if (registry.get(manifest.id)) throw new Error("That ID already belongs to a built-in adapter.");
    if (state.importedManifests.some((item) => item.id === manifest.id)) throw new Error("That manifest is already imported.");
    const clean = {
      id: manifest.id,
      name: String(manifest.name).slice(0, 80),
      version: String(manifest.version).slice(0, 40),
      description: String(manifest.description || "Imported source metadata.").slice(0, 240),
      allowedOrigins: manifest.allowedOrigins.map((origin) => new URL(origin).origin),
      importedAt: Date.now()
    };
    state.importedManifests.push(clean);
    saveState(state);
    render();
    notify("Manifest metadata validated and saved. No code was executed.");
  } catch (error) {
    if (feedback) feedback.innerHTML = '<div class="notice error">' + escapeHTML(error.message) + '</div>';
  }
}

function exportData() {
  const blob = new Blob([JSON.stringify({ app: "Kairo", version: 1, exportedAt: new Date().toISOString(), state }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "kairo-library-backup.json";
  link.click();
  URL.revokeObjectURL(url);
  notify("Library backup exported.");
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && currentPlayback) closePlayer();
});

render();
if (isAnimeCatalogEnabled()) loadPopularAnime(true);