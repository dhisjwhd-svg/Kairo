const root=document.querySelector("#app");
const state={items:[],series:null,episodes:[],page:1,query:"",busy:false,player:null,progress:JSON.parse(localStorage.getItem("kairo-watch-progress")||"{}"),hls:null};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pick=(x,...keys)=>keys.map(k=>x?.[k]).find(v=>v!=null&&v!=="");
const rows=x=>Array.isArray(x)?x:[x?.anime,x?.data?.episodes,x?.data,x?.results,x?.items,x?.episodes].find(Array.isArray)||[];
const title=x=>String(pick(x,"title","name","anime_title","jname","english_title")||"Untitled anime");
const poster=x=>pick(x,"poster","poster_url","image","img","thumbnail","cover","cover_image")||x?.posterImage?.large||x?.posterImage?.medium||"";
const id=x=>String(pick(x,"id","anime_id","animeId","slug","series_id")||"");
const api=async path=>{let target=path;if(path.startsWith("/api/anime/recent"))target="https://anikotoapi.site/recent-anime"+path.slice("/api/anime/recent".length);else if(path.startsWith("/api/anime/series/"))target="https://anikotoapi.site/series/"+encodeURIComponent(decodeURIComponent(path.slice("/api/anime/series/".length)));const r=await fetch(target,{headers:{accept:"application/json"}});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"Anikoto request failed ("+r.status+")");return d};
function shell(body){root.innerHTML='<div class="kp"><header class="kp-head"><a class="kp-logo" href="#" data-home>kairo<span>.</span></a><span class="kp-source">NATIVE ANIME PLAYER</span></header>'+body+'<footer class="kp-foot">Kairo · Your anime, organized.</footer></div>'}
function card(x){return '<button class="kp-card" data-open="'+esc(id(x))+'"><img loading="lazy" src="'+esc(poster(x))+'" alt=""><span class="kp-card-info"><b>'+esc(title(x))+'</b><small>'+esc(pick(x,"year","release_year","type","format")||"Anime")+'</small></span></button>'}
function bindCards(){root.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>openSeries(b.dataset.open))}
function home(){shell('<section class="kp-hero"><div class="kp-kicker">YOUR ANIME SPACE</div><h1>Find your next<br>favorite story.</h1><p>Explore series, seasons and episodes. Watch directly in Kairo.</p><form id="kp-search" class="kp-search"><input id="kp-query" placeholder="Search anime…" value="'+esc(state.query)+'"><button>Search</button></form></section><section class="kp-section"><div class="kp-section-head"><h2>Recently updated</h2><span>ANIKOTO CATALOGUE</span></div><div id="kp-grid" class="kp-grid">'+(state.busy?'<p class="kp-note">Loading anime…</p>':state.items.map(card).join(""))+'</div><button class="kp-more" data-more>Load more</button><p class="kp-note" id="kp-error"></p></section>');document.querySelector("#kp-search").onsubmit=e=>{e.preventDefault();state.query=document.querySelector("#kp-query").value.trim().toLowerCase();filter()};document.querySelector("[data-more]").onclick=()=>load();document.querySelector("[data-home]").onclick=e=>{e.preventDefault();state.query="";load(true)};bindCards()}
function filter(){const filtered=state.items.filter(x=>title(x).toLowerCase().includes(state.query));document.querySelector("#kp-grid").innerHTML=filtered.map(card).join("")||'<p class="kp-note">No matching titles in the loaded catalogue.</p>';bindCards()}
async function load(reset=false){if(state.busy)return;if(reset){state.items=[];state.page=1}state.busy=true;home();try{const data=await api("/api/anime/recent?page="+state.page);const incoming=rows(data).filter(x=>id(x));const seen=new Set(state.items.map(id));state.items.push(...incoming.filter(x=>!seen.has(id(x))));state.page++;state.busy=false;home();if(state.query)filter()}catch(e){state.busy=false;home();document.querySelector("#kp-error").textContent=e.message+" · Anikoto's public API may be rate-limited or unavailable."}}
function normalizeEpisode(ep,i){const n=pick(ep,"number","episode_number","episode","ep")||i+1;const urls=ep.embed_url||ep.embed_urls||ep;const sub=typeof urls==="string"?urls:pick(urls,"sub","SUB","subbed");const dub=typeof urls==="object"?pick(urls,"dub","DUB","dubbed"):null;return {...ep,_index:i,_number:n,_sub:sub,_dub:dub,_season:Number(pick(ep,"season","season_number")||1)}}
async function openSeries(seriesId){shell('<p class="kp-note">Loading series and episodes…</p>');try{const data=await api("/api/anime/series/"+encodeURIComponent(seriesId));const raw=data.data||data.result||data;const anime=raw.anime||raw.series||raw;const eps=rows(raw.episodes?{episodes:raw.episodes}:raw).length?rows(raw.episodes?{episodes:raw.episodes}:raw):rows(anime);state.series={id:seriesId,title:title(anime),poster:poster(anime)||poster(state.items.find(x=>id(x)===seriesId)),description:pick(anime,"synopsis","description","overview")||"",year:pick(anime,"year","release_year")||"",raw:anime};state.episodes=eps.map(normalizeEpisode);details()}catch(e){shell('<button class="kp-back" data-home>← Catalogue</button><p class="kp-note">'+esc(e.message)+'</p>');root.querySelector("[data-home]").onclick=()=>home()}}
function details(){const s=state.series;const seasons={};state.episodes.forEach(ep=>(seasons[ep._season]??=[]).push(ep));const keys=Object.keys(seasons).sort((a,b)=>Number(a)-Number(b));shell('<button class="kp-back" data-back>← Browse anime</button><section class="kp-detail"><img src="'+esc(s.poster)+'" alt=""><div><div class="kp-kicker">SERIES DETAILS</div><h1>'+esc(s.title)+'</h1><p>'+esc(s.description||"Explore the complete episode collection.")+'</p><small>'+esc(s.year)+'</small></div></section><section class="kp-section"><div class="kp-section-head"><h2>Seasons & episodes</h2><span>'+state.episodes.length+' EPISODES</span></div>'+keys.map(k=>'<details class="kp-season" open><summary>Season '+esc(k)+' <small>'+seasons[k].length+' episodes</small></summary>'+seasons[k].map(ep=>{const n=ep._number;const watched=state.progress[s.id+":"+ep._index];return '<div class="kp-episode"><div><b>Episode '+esc(n)+' · '+esc(pick(ep,"title","name","episode_title")||"Episode "+n)+'</b><small>'+esc(pick(ep,"duration","runtime")||"")+(watched?' · Continue watching':'')+'</small></div><div class="kp-episode-actions">'+(ep._sub?'<button data-ep="'+ep._index+'" data-lang="sub">SUB</button>':"")+(ep._dub?'<button data-ep="'+ep._index+'" data-lang="dub">DUB</button>':"")+'</div></div>'}).join("")+'</details>').join("")||'<p class="kp-note">No episodes were returned for this series.</p>'+'</section>');root.querySelector("[data-back]").onclick=()=>home();root.querySelectorAll("[data-ep]").forEach(b=>b.onclick=()=>playEpisode(Number(b.dataset.ep),b.dataset.lang))}
async function anilistIdFor(titleText){
 const query=`query ($search:String){Media(search:$search,type:ANIME){id title{english romaji native}}}`;
 const r=await fetch("https://graphql.anilist.co",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({query,variables:{search:titleText}})});
 if(!r.ok)throw Error("AniList title matching failed ("+r.status+")");
 const j=await r.json();const id=j?.data?.Media?.id;if(!id)throw Error("Could not match this Anikoto title to an AniList ID.");return id;
}
async function resolveStream(index,language){
 const ep=state.episodes[index];const animeId=await anilistIdFor(state.series.title);
 const episode=Number(ep._number);if(!Number.isFinite(episode)||episode<1)throw Error("Invalid episode number from Anikoto.");
 const endpoint="https://anivexa-api.vercel.app/watch/anikoto/"+animeId+"/"+language+"/anikoto-"+episode;
 const r=await fetch(endpoint,{headers:{Accept:"application/json"}});
 if(!r.ok)throw Error("Anikoto stream resolver returned HTTP "+r.status+".");
 const data=await r.json();
 const slot=language==="dub"?data.sdub:data.ssub;
 const stream=slot?.streams?.[0]?.url||data.hlsProxyUrl||data.m3u8||data.url||data.streams?.[0]?.url||data.streams?.[0]?.file;
 if(!stream)throw Error(data.error||"Anivexa returned no stream for "+language+".");
 return {url:stream,referer:slot?.streams?.[0]?.referer,subtitles:slot?.subtitles||data.subtitles||data.tracks||[],mode:"hls"};
}
async function playEpisode(index,language){
 const ep=state.episodes[index];if(!ep)return;
 state.currentIndex=index;state.language=language;
 const next=state.episodes[index+1],prev=state.episodes[index-1];
 shell('<button class="kp-back" data-back>← Episodes</button><section class="kp-player-wrap"><div class="kp-kicker">ANIKOTO · NATIVE STREAM · '+esc(language.toUpperCase())+'</div><h2>'+esc(state.series.title)+' — Episode '+esc(ep._number)+'</h2><div class="kp-embed-frame"><video id="kp-native-video" controls playsinline preload="metadata" style="display:block;width:100%;height:100%;background:#000;object-fit:contain"></video></div><div class="kp-player-tools"><span id="kp-stream-status">Resolving playable stream…</span><button data-prev '+(!prev?"disabled":"")+'>Previous</button><button data-next '+(!next?"disabled":"")+'>Next episode →</button></div><p class="kp-note" id="kp-stream-error"></p></section>');
 root.querySelector("[data-back]").onclick=details;
 root.querySelector("[data-prev]").onclick=()=>playEpisode(index-1,language);
 root.querySelector("[data-next]").onclick=()=>playEpisode(index+1,language);
 const video=root.querySelector("#kp-native-video"),status=root.querySelector("#kp-stream-status"),error=root.querySelector("#kp-stream-error");
 try{
  const resolved=await resolveStream(index,language);
  if(!root.contains(video))return;
  const url=new URL(resolved.url,location.href);
  if(url.protocol!=="https:"&&url.origin!==location.origin)throw Error("Resolver returned an insecure stream URL.");
  (resolved.subtitles||[]).forEach((track,i)=>{const src=track.url||track.file||track.src;if(!src)return;const t=document.createElement("track");t.kind="subtitles";t.label=track.label||track.lang||"Subtitle "+(i+1);t.srclang=track.lang||track.srclang||"en";t.src=src;if(i===0)t.default=true;video.appendChild(t)});
  if(/\.m3u8(?:$|\?)/i.test(url.href)){
   if(video.canPlayType("application/vnd.apple.mpegurl"))video.src=url.href;
   else{
    if(!window.Hls){await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";s.onload=resolve;s.onerror=()=>reject(Error("Could not load HLS playback engine."));document.head.appendChild(s)})}
    if(!window.Hls.isSupported())throw Error("This browser cannot play this HLS stream.");
    if(state.hls)state.hls.destroy();state.hls=new window.Hls({enableWorker:true});state.hls.loadSource(url.href);state.hls.attachMedia(video);
   }
  }else video.src=url.href;
  status.textContent="Stream resolved · "+language.toUpperCase();
  video.addEventListener("timeupdate",()=>{state.progress[state.series.id+":"+index]=video.currentTime;localStorage.setItem("kairo-watch-progress",JSON.stringify(state.progress))});
  video.addEventListener("error",()=>{error.textContent="The stream URL was returned, but this browser could not decode or access the media."});
  try{await video.play()}catch{status.textContent="Stream ready · press Play to start";}
 }catch(e){status.textContent="Playback unavailable";error.textContent=e.message;console.error("Kairo stream resolution failed",e)}
}
load(true);
