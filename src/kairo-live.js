const root = document.querySelector("#app");
const API = "https://anikotoapi.site";
const PLAYER_HOSTS = new Set(["megaplay.buzz", "www.megaplay.buzz"]);
const PAGE_SIZE = 24;
const state = { page: "home", query: "", items: [], selected: null, episodes: [], loading: false, error: "", offset: 1, hasMore: true, favourites: new Set(JSON.parse(localStorage.getItem("kairo.favourites.v2") || "[]")) };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const rows = (p) => Array.isArray(p) ? p : [p?.anime,p?.data,p?.results,p?.items].find(Array.isArray) || [];
function titleOf(x) { return String(x?.title || x?.name || x?.anime_title || x?.jname || "Untitled anime"); }
function posterOf(x) { const u = x?.poster || x?.poster_url || x?.image || x?.img || x?.thumbnail || x?.posterImage?.medium || ""; try { return new URL(u).protocol === "https:" ? u : ""; } catch { return ""; } }
function idOf(x) { return String(x?.id ?? x?.anime_id ?? x?.animeId ?? x?.slug ?? ""); }
async function request(path, signal) {
  const response = await fetch(API + path, { headers: { Accept: "application/json" }, signal, cache: "no-store" });
  if (!response.ok) throw new Error("AnikotoTV request failed (HTTP " + response.status + ").");
  const payload = await response.json();
  if (payload?.ok === false || payload?.success === false || payload?.error) throw new Error(payload.message || payload.error?.message || "AnikotoTV could not complete the request.");
  return payload;
}
function card(x) {
  const id = idOf(x), image = posterOf(x), title = titleOf(x);
  return '<button class="anime-card" data-open="' + esc(id) + '">' + (image ? '<img loading="lazy" src="' + esc(image) + '" alt="">' : '<span class="poster-fallback">K.</span>') + '<span class="anime-card-copy"><strong>' + esc(title) + '</strong><small>' + esc(x.type || x.format || "Anime") + ' · ' + esc(x.year || x.release_year || "Catalogue") + '</small></span></button>';
}
function render() {
  const active = state.page;
  const content = active === "sources" ? '<section class="panel"><p class="eyebrow">SOURCE STATUS</p><h1>AnikotoTV</h1><p>Connected catalogue: anikotoapi.site</p><p class="muted">Catalogue and episode metadata are loaded directly from the public source API. Episode embeds are opened only when the source returns a valid MegaPlay URL.</p><button class="action" data-refresh>Refresh catalogue</button></section>' :
    active === "library" ? '<section class="panel"><p class="eyebrow">YOUR COLLECTION</p><h1>Saved anime</h1>' + (state.items.filter(x => state.favourites.has(idOf(x))).map(card).join("") || '<p class="muted">Save titles from Discover to keep them here.</p>') + '</section>' :
    active === "settings" ? '<section class="panel"><p class="eyebrow">PREFERENCES</p><h1>Kairo settings</h1><p class="muted">Your saved titles stay in this browser.</p><button class="action" data-clear>Clear saved titles</button></section>' :
    state.selected ? detailView() : '<section class="hero"><p class="eyebrow">YOUR PERSONAL ANIME SPACE</p><h1>Anime, ready when you are.</h1><p>Discover something new, open a series, and choose an available episode.</p><form id="search"><input id="query" aria-label="Search anime" placeholder="Search anime titles…" value="' + esc(state.query) + '"><button class="action">Search</button></form></section><section class="section-head"><div><p class="eyebrow">' + (active === "home" ? "FRESH FROM ANIKOTOTV" : "CATALOGUE") + '</p><h2>' + (active === "home" ? "Recently added" : "Discover anime") + '</h2></div><button class="text-action" data-refresh>Refresh ↻</button></section>' + (state.loading ? '<p class="muted">Loading anime and covers…</p>' : "") + (state.error ? '<p class="error">' + esc(state.error) + '</p>' : "") + '<div class="anime-grid">' + state.items.map(card).join("") + '</div>' + (state.hasMore && !state.query ? '<button class="action" data-more>Load more</button>' : "");
  root.innerHTML = '<div class="kairo-app"><header class="topbar"><a class="brand" href="#" data-page="home">kairo<span>.</span></a><span class="top-note">ANIME LIBRARY</span></header><nav class="nav">' + [["home","Home"],["discover","Discover"],["library","Library"],["sources","Sources"],["settings","Settings"]].map(([id,label]) => '<button class="' + (active===id?"active":"") + '" data-page="' + id + '">' + label + '</button>').join("") + '</nav><main>' + content + '</main><footer>kairo. <span>Made for your watch space.</span></footer></div>' + (state.player ? '<div class="player-backdrop"><section class="player"><button class="close" data-close>Close ✕</button><h2>' + esc(state.player.title) + '</h2><iframe src="' + esc(state.player.url) + '" title="' + esc(state.player.title) + '" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe><p class="muted">Playback is provided by the selected source embed.</p></section></div>' : "");
}
function detailView() {
  const x = state.selected, id = idOf(x), title = titleOf(x), image = posterOf(x);
  return '<button class="text-action" data-back>← Back to catalogue</button><section class="detail panel">' + (image ? '<img src="' + esc(image) + '" alt="">' : "") + '<div><p class="eyebrow">ANIKOTOTV SERIES</p><h1>' + esc(title) + '</h1><p class="muted">' + esc(x.synopsis || x.description || "Series information from AnikotoTV.") + '</p><button class="action" data-fav="' + esc(id) + '">' + (state.favourites.has(id) ? "♥ Saved" : "♡ Save to library") + '</button></div></section><section class="section-head"><h2>Episodes</h2></section>' + (state.loading ? '<p class="muted">Loading episodes…</p>' : "") + (state.error ? '<p class="error">' + esc(state.error) + '</p>' : "") + '<div class="episode-list">' + state.episodes.map((e,i) => { const a=e.attributes||e, n=a.number ?? a.episode_number ?? i+1, embeds=a.embed_url||a.embed_urls||a; const sub=validEmbed(embeds?.sub||embeds?.SUB||a.sub_url), dub=validEmbed(embeds?.dub||embeds?.DUB||a.dub_url); return '<article><div><strong>Episode ' + esc(n) + ' · ' + esc(a.title||a.name||"Episode") + '</strong><small>' + esc(a.duration||a.runtime||"") + '</small></div>' + (sub ? '<button data-play="' + esc(sub) + '" data-title="' + esc(title+" · Episode "+n+" (Sub)") + '">Sub ▶</button>' : "") + (dub ? '<button data-play="' + esc(dub) + '" data-title="' + esc(title+" · Episode "+n+" (Dub)") + '">Dub ▶</button>' : "") + (!sub&&!dub ? '<small class="muted">No playable embed listed</small>' : "") + '</article>'; }).join("") + '</div>';
}
function validEmbed(value) { try { const u=new URL(value); return u.protocol==="https:" && PLAYER_HOSTS.has(u.hostname) && u.pathname.startsWith("/stream/") ? u.href : ""; } catch { return ""; } }
async function load(reset=true) {
  if (state.loading) return;
  if (reset) { state.offset=1; state.items=[]; state.hasMore=true; }
  state.loading=true; state.error=""; render();
  try {
    const payload=await request("/recent-anime?page="+state.offset+"&per_page="+PAGE_SIZE);
    const found=rows(payload), seen=new Set(state.items.map(idOf));
    const fresh=found.filter(x=>idOf(x)&&!seen.has(idOf(x)));
    state.items=reset?fresh:[...state.items,...fresh];
    const p=payload.pagination||payload.data?.pagination||{};
    state.hasMore=Boolean(p.has_next??p.hasNext??p.has_more??(found.length===PAGE_SIZE));
    state.offset+=1;
    if(state.query) state.items=state.items.filter(x=>titleOf(x).toLocaleLowerCase().includes(state.query.toLocaleLowerCase()));
    if(!state.items.length) state.error="No titles found. Try another search or refresh the catalogue.";
  } catch(e) { state.error=e.message||"Could not load the AnikotoTV catalogue."; }
  finally { state.loading=false; render(); }
}
async function openSeries(id) {
  const x=state.items.find(item=>idOf(item)===id); if(!x) return;
  state.selected=x; state.episodes=[]; state.loading=true; state.error=""; render();
  try {
    const payload=await request("/series/"+encodeURIComponent(id));
    const data=payload.data||payload.result||payload;
    state.selected=data.anime||data.series||data;
    state.episodes=Array.isArray(data.episodes)?data.episodes:Array.isArray(data.anime?.episodes)?data.anime.episodes:[];
    if(!state.episodes.length) state.error="The source did not return episode entries for this title.";
  } catch(e) { state.error=e.message||"Could not load series episodes."; }
  finally { state.loading=false; render(); }
}
root.addEventListener("click", e => {
  const b=e.target.closest("button,a"); if(!b) return;
  if(b.dataset.page){ e.preventDefault(); state.page=b.dataset.page; state.selected=null; state.player=null; render(); if(state.page==="home"&&!state.items.length) load(true); }
  if(b.dataset.open) openSeries(b.dataset.open);
  if(b.hasAttribute("data-refresh")) { state.selected=null; state.query=""; load(true); }
  if(b.hasAttribute("data-more")) load(false);
  if(b.hasAttribute("data-back")) { state.selected=null; state.error=""; render(); }
  if(b.dataset.fav) { state.favourites.has(b.dataset.fav)?state.favourites.delete(b.dataset.fav):state.favourites.add(b.dataset.fav); localStorage.setItem("kairo.favourites.v2",JSON.stringify([...state.favourites])); render(); }
  if(b.dataset.play) { const url=validEmbed(b.dataset.play); if(url){ state.player={url,title:b.dataset.title||"Anime"}; render(); } }
  if(b.hasAttribute("data-close")) { state.player=null; render(); }
  if(b.hasAttribute("data-clear")) { state.favourites.clear(); localStorage.removeItem("kairo.favourites.v2"); render(); }
});
root.addEventListener("submit", e => { if(e.target.id!=="search") return; e.preventDefault(); state.query=document.querySelector("#query").value.trim(); state.page="discover"; state.selected=null; load(true); });
render();
load(true);
