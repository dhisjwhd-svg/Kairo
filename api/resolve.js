const allowedEmbed=new Set(["megaplay.buzz","www.megaplay.buzz"]);
const allowedMedia=host=>host==="megaplay.buzz"||host.endsWith(".kotocdn.com")||host==="kotocdn.com";
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 let embed;try{embed=new URL(String(req.query.url||""))}catch{return res.status(400).json({error:"Invalid player URL"})}
 if(embed.protocol!=="https:"||!allowedEmbed.has(embed.hostname)||!embed.pathname.startsWith("/stream/"))return res.status(403).json({error:"Untrusted player host"});
 try{
  const headers={"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36","referer":"https://megaplay.buzz/","accept":"text/html,application/xhtml+xml"};
  const page=await fetch(embed.href,{headers,redirect:"follow",signal:AbortSignal.timeout(15000)});if(!page.ok)throw Error("Player page unavailable");
  const html=await page.text();const id=html.match(/data-id=["']([^"'<>]+)["']/i)?.[1]||html.match(/getSources\\?\(["']([^"'<>]+)["']/i)?.[1];if(!id)throw Error("Provider did not expose a playable source");
  const response=await fetch("https://megaplay.buzz/stream/getSources?id="+encodeURIComponent(id),{headers:{...headers,origin:"https://megaplay.buzz",referer:embed.href,accept:"application/json, text/plain, */*"},signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error("Provider source request failed");
  const data=await response.json();const sources=Array.isArray(data.sources)?data.sources:[];const source=sources.find(x=>typeof x.file==="string"&&/^https:\/\//i.test(x.file));if(!source)throw Error("No direct media source was provided");
  const media=new URL(source.file);if(media.protocol!=="https:"||!allowedMedia(media.hostname))throw Error("Media host is not approved");
  const proxy=url=>"/api/media?url="+encodeURIComponent(url);
  const tracks=(Array.isArray(data.tracks)?data.tracks:[]).filter(t=>typeof t.file==="string").map(t=>{try{const u=new URL(t.file);return u.protocol==="https:"&&allowedMedia(u.hostname)?{file:proxy(u.href),label:String(t.label||t.language||"Subtitles"),srclang:String(t.language||"und"),kind:"captions"}:null}catch{return null}}).filter(Boolean);
  res.setHeader("Cache-Control","no-store");return res.status(200).json({url:proxy(media.href),type:/\.m3u8(?:$|\?)/i.test(media.href)?"hls":"video",tracks});
 }catch(e){return res.status(502).json({error:e.message||"Native playback could not be resolved"})}
}