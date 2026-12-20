/* Kairo Runtime — original browser module contract.
 * Supports Kairo-authored/authorized adapters only. This is not a Synthetiq Player clone.
 */
(()=>{"use strict";
const VERSION="1.0.0";
const handlers=["search","details","episodes","resolve"];
const state={modules:new Map(),active:null};
const allowedTypes=new Set(["anime","video","catalogue"]);
function safeText(v,max=500){return typeof v==="string"?v.trim().slice(0,max):""}
function validUrl(value,origins){
  let u;try{u=new URL(value)}catch{return false}
  return u.protocol==="https:"&&origins.includes(u.origin);
}
function validateManifest(m){
  if(!m||typeof m!=="object")throw Error("Manifest must be a JSON object.");
  if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(m.id||""))throw Error("Invalid module id.");
  if(!safeText(m.name,80)||!allowedTypes.has(m.type))throw Error("Manifest name or type is invalid.");
  if(m.runtime!=="kairo-v1")throw Error("Unsupported Kairo runtime contract.");
  if(!Array.isArray(m.allowedOrigins)||m.allowedOrigins.length>12)throw Error("Declare up to 12 allowed HTTPS origins.");
  for(const origin of m.allowedOrigins){let u;try{u=new URL(origin)}catch{throw Error("Invalid allowed origin.")}if(u.protocol!=="https:"||u.origin!==origin)throw Error("Origins must be exact HTTPS origins.");}
  return Object.freeze({id:m.id,name:safeText(m.name,80),type:m.type,version:safeText(m.version,32)||"1.0.0",allowedOrigins:[...m.allowedOrigins]});
}
async function register(manifest,adapter){
  const m=validateManifest(manifest);
  if(!adapter||typeof adapter!=="object")throw Error("Adapter object is required.");
  const methods={};
  for(const key of handlers)if(typeof adapter[key]==="function")methods[key]=adapter[key];
  if(!methods.search)throw Error("Adapter must provide search(query).");
  state.modules.set(m.id,{manifest:m,methods});return {id:m.id,name:m.name,version:m.version,handlers:Object.keys(methods)};
}
async function invoke(id,method,...args){
  const entry=state.modules.get(id);if(!entry)throw Error("Module is not registered.");
  const fn=entry.methods[method];if(!fn)throw Error("This module does not implement "+method+".");
  const origins=entry.manifest.allowedOrigins;
  const api=Object.freeze({
    request:async(url,options={})=>{
      if(!validUrl(url,origins))throw Error("Request blocked: URL origin is not declared by this module.");
      const method=String(options.method||"GET").toUpperCase();
      if(!["GET","HEAD","POST"].includes(method))throw Error("Request method is not allowed.");
      const response=await fetch(url,{method,headers:{"Accept":"application/json,text/html;q=0.8",...(options.headers||{})},body:method==="POST"?(typeof options.body==="string"?options.body:JSON.stringify(options.body??{})):undefined,credentials:"omit",redirect:"follow",referrerPolicy:"no-referrer"});
      if(!validUrl(response.url,origins))throw Error("Request blocked: redirect left the declared origin list.");
      const text=await response.text();if(text.length>1_500_000)throw Error("Response exceeds Kairo's 1.5 MB limit.");
      return Object.freeze({ok:response.ok,status:response.status,url:response.url,text,json:()=>JSON.parse(text)});
    },
    allowedOrigins:Object.freeze([...origins])
  });
  const result=await fn(...args,api);
  return JSON.parse(JSON.stringify(result));
}
function list(){return [...state.modules.values()].map(x=>({ ...x.manifest,handlers:Object.keys(x.methods)}))}
window.KairoRuntime=Object.freeze({version:VERSION,register,invoke,list,unregister:id=>state.modules.delete(id)});
})();