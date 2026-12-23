const allowed=host=>host==="megaplay.buzz"||host==="kotocdn.com"||host.endsWith(".kotocdn.com");
const proxy=url=>"/api/media?url="+encodeURIComponent(url);
export default async function handler(req,res){
 if(req.method!=="GET"&&req.method!=="HEAD")return res.status(405).end();
 let target;try{target=new URL(String(req.query.url||""))}catch{return res.status(400).send("Invalid media URL")}
 if(target.protocol!=="https:"||!allowed(target.hostname))return res.status(403).send("Media host not allowed");
 try{
  const headers={"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36","referer":"https://megaplay.buzz/","origin":"https://megaplay.buzz"};
  if(req.headers.range)headers.range=req.headers.range;
  const upstream=await fetch(target.href,{method:req.method,headers,redirect:"follow",signal:AbortSignal.timeout(25000)});
  if(!upstream.ok&&upstream.status!==206) return res.status(upstream.status).send("Upstream media request failed");
  const type=upstream.headers.get("content-type")||"application/octet-stream";
  res.setHeader("Content-Type",type);res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Expose-Headers","Content-Length,Content-Range,Accept-Ranges");res.setHeader("Accept-Ranges",upstream.headers.get("accept-ranges")||"bytes");res.setHeader("Cache-Control","public, max-age=60");
  for(const h of ["content-length","content-range"])if(upstream.headers.get(h))res.setHeader(h==="content-length"?"Content-Length":"Content-Range",upstream.headers.get(h));
  if(req.method==="HEAD")return res.status(upstream.status).end();
  const body=Buffer.from(await upstream.arrayBuffer());
  if(/mpegurl|\.m3u8/i.test(type)||target.pathname.endsWith(".m3u8")){
   let playlist=body.toString("utf8");
   playlist=playlist.split(/\r?\n/).map(line=>{
    const trimmed=line.trim();if(!trimmed)return line;
    if(trimmed.startsWith("#"))return line.replace(/URI="([^"]+)"/g,(_,uri)=>{try{const u=new URL(uri,target.href);return 'URI="'+proxy(u.href)+'"'}catch{return 'URI="'+uri+'"'}});
    try{return proxy(new URL(trimmed,target.href).href)}catch{return line}
   }).join("\n");
   res.setHeader("Content-Type","application/vnd.apple.mpegurl");return res.status(upstream.status).send(playlist);
  }
  return res.status(upstream.status).send(body);
 }catch(e){return res.status(502).send("Media proxy failed: "+(e.message||"upstream error"))}
}