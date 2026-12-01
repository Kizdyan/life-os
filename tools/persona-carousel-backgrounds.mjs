// Server-only provider. Library fallback never requires credentials or network.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {inflateSync} from 'node:zlib';
const config=JSON.parse(await readFile(new URL('../config/carousel-backgrounds.json',import.meta.url),'utf8'));
export function browserSourceRequestPolicy(state,{url,resourceType}){
 try{const u=new URL(url);if(resourceType!=='Document'||u.protocol!=='https:'||!state.hosts.includes(u.hostname)||u.username||u.password||u.port)return false;return ++state.documents<=3}catch{return false}
}
/** Use the installed browser's network stack for free public sources when the
 * host resolver is unavailable. No JavaScript, credentials or arbitrary hosts. */
export async function fetchPublicBytesInBrowser(url,{hosts,maxBytes=2*1024*1024,env=process.env}={}){
 const allowed=value=>{try{const u=new URL(value);return u.protocol==='https:'&&hosts?.includes(u.hostname)&&!u.username&&!u.password&&!u.port}catch{return false}};
 if(!allowed(url)||!Array.isArray(hosts)||!hosts.length||maxBytes<1||maxBytes>8*1024*1024)throw Error('Untrusted browser source');
 if(!env.PERSONA_PLAYWRIGHT_MODULE?.startsWith('file:///')||!env.CHROME_PATH)throw Error('Installed source browser not configured');
 const {chromium}=await import(env.PERSONA_PLAYWRIGHT_MODULE),browser=await chromium.launch({headless:true,executablePath:env.CHROME_PATH,timeout:15000});
 const deadline=setTimeout(()=>{void browser.close().catch(()=>{})},20000);
 try{const context=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'}),page=await context.newPage(),cdp=await context.newCDPSession(page),policy={hosts,documents:0};let interceptionError;
  // Playwright route handlers cover only the first URL in a redirect chain.
  // Chromium Fetch pauses EACH redirected request before any transmission.
  cdp.on('Fetch.requestPaused',event=>{const ok=browserSourceRequestPolicy(policy,{url:event.request.url,resourceType:event.resourceType});void cdp.send(ok?'Fetch.continueRequest':'Fetch.failRequest',{requestId:event.requestId,...(ok?{}:{errorReason:'BlockedByClient'})}).catch(error=>{interceptionError=error})});
  await cdp.send('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]});
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:15000});if(!response||!allowed(response.url()))throw Error('Untrusted browser response');const headers=await response.allHeaders();if(Number(headers['content-length'])>maxBytes)throw Error('Browser source too large');
  const bytes=await response.body();if(interceptionError)throw Error('Source interception failed');if(bytes.length>maxBytes)throw Error('Browser source too large');return {bytes,url:response.url(),status:response.status(),headers};
 }finally{clearTimeout(deadline);await browser.close()}
}
export function editorialImageCache(env=process.env){
 if(env.PERSONA_EDITORIAL_IMAGE_CACHE_DIR)return resolve(env.PERSONA_EDITORIAL_IMAGE_CACHE_DIR);
 if(!env.PERSONA_EDITORIAL_HANDOFF_DIR)throw Error('Editorial image cache not configured');
 return resolve(env.PERSONA_EDITORIAL_HANDOFF_DIR,'../image-cache');
}
const imageHash=bytes=>createHash('sha256').update(bytes).digest('hex');
async function limitedBytes(response,limit){
 if(!response.ok)throw Error('Commons HTTP '+response.status);
 if(Number(response.headers.get('content-length'))>limit)throw Error('Commons response too large');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error('Commons response too large');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
 return Buffer.concat(chunks);
}
function photoBytes(bytes,mime){return bytes.length>=1024&&(mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217:mime==='image/png'&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))}
const plain=value=>String(value??'').replace(/<[^>]*>/g,' ').replace(/&(?:quot|amp|lt|gt|#39);/g,x=>({'&quot;':'"','&amp;':'&','&lt;':'<','&gt;':'>','&#39;':"'"}[x])).replace(/\s+/g,' ').trim();
function publicCommonsUrl(value,host){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password&&!u.port?u.href:null}catch{return null}}
const publicCommonsImageUrl=value=>publicCommonsUrl(value,'upload.wikimedia.org')??publicCommonsUrl(value,'thumb.wikimedia.org');
const creditedLicense=(license,author,url)=>license==='CC BY 4.0'&&typeof author==='string'&&author.trim().length>0&&url==='https://creativecommons.org/licenses/by/4.0/';
export function validCommonsAsset(a){
 return a?.provider==='wikimedia-commons'&&a.generated===false&&/^[a-f0-9]{64}$/.test(a.sha256??'')&&a.id==='commons-'+a.sha256&&(['CC0','Public domain'].includes(a.license)||creditedLicense(a.license,a.author,a.licenseUrl)&&a.attributionRequired===true&&typeof a.attribution==='string'&&a.attribution.includes(a.author)&&a.attribution.includes(a.licenseUrl))&&['image/jpeg','image/png'].includes(a.mime)&&a.width>=900&&a.height>=600&&a.width<=20000&&a.height<=20000&&Number.isFinite(Date.parse(a.fetchedAt))&&typeof a.author==='string'&&a.author.length<=1000&&typeof a.title==='string'&&a.title.length<=500&&Boolean(publicCommonsUrl(a.sourceUrl,'commons.wikimedia.org'))&&Boolean(publicCommonsImageUrl(a.downloadUrl));
}
/** Free source imagery, never image generation. CC0 / public domain by default;
 * optional CC BY 4.0 retains required credits. Author review remains mandatory. */
export async function searchCommonsImages(query,{cache,fetchImpl=fetch,onSearchEvidence=async()=>{},env=process.env,browserFetch=fetchPublicBytesInBrowser}={}){
 if(typeof query!=='string'||!query.trim()||query.length>160||/[\x00-\x1f]/.test(query))throw Error('Invalid Commons query');
 if(!cache)throw Error('Editorial image cache not configured');
 const options=()=>({redirect:'error',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'PersonaEditorial/1.0 (source-backed draft review)'}});
 const request=async url=>{try{if(env.PERSONA_PUBLIC_SOURCE_TRANSPORT==='chromium'){const found=await browserFetch(url,{hosts:['commons.wikimedia.org','upload.wikimedia.org','thumb.wikimedia.org'],maxBytes:8*1024*1024,env});
  // Playwright joins Set-Cookie with newlines, invalid in a Fetch Headers record.
  // The bytes are already decoded/bounded; only their media type is relevant.
  return new Response(found.bytes,{status:found.status,headers:{'content-type':found.headers['content-type']??'application/octet-stream'}})}return await fetchImpl(url,options())}catch{throw Object.assign(Error('COMMONS_SOURCE_UNAVAILABLE: public image source request failed; no paid fallback'),{code:'COMMONS_SOURCE_UNAVAILABLE'})}};
 const assets=[];await mkdir(cache,{recursive:true});
 // Keep model-selected subject terms; atmosphere alone cannot supply an image.
 const modifiers=new Set(['close','up','closeup','close-up','instrument','photograph','photography','photo','cinematic','detail','detailed','moody','lighting','warm','empty','room','interior','and','the','with','for']);
 const terms=[...new Set((query.toLowerCase().match(/[a-z][a-z-]{2,}/g)??[]).filter(w=>!modifiers.has(w)))];
 if(!terms.length)return [];
 // Full-text metadata can mention music on an unrelated object's page. Require
 // an actual model-selected subject in the file title as a minimum retrieval
 // gate, not a claim that the photograph is artistically suitable.
 const attributionEnabled=env.PERSONA_CAROUSEL_ATTRIBUTION_IMAGES==='1';
 const subjects=terms.slice(0,2).flatMap(t=>[...(attributionEnabled?['intitle:'+t+' filetype:bitmap hastemplate:cc-by-4.0']:[]),'intitle:'+t+' filetype:bitmap hastemplate:PD-USGov','intitle:'+t+' filetype:bitmap hastemplate:cc-zero']);
 // Bounded elementary title searches: grouped repeated intitle predicates gave
 // empty results in the live API. Prefer public-domain / CC0 sources, then still
 // verify every returned license. MediaWiki Help:CirrusSearch#Hastemplate.
 for(const actualQuery of subjects){
 const api=new URL('https://commons.wikimedia.org/w/api.php');
 api.search=new URLSearchParams({action:'query',generator:'search',gsrsearch:actualQuery,gsrnamespace:'6',gsrlimit:'12',prop:'imageinfo',iiprop:'url|extmetadata|size|mime',iiurlwidth:'1600',format:'json'}).toString();
 const data=JSON.parse((await limitedBytes(await request(api.href),1024*1024)).toString('utf8'));
 if(data.error){await onSearchEvidence({query:actualQuery,error:String(data.error.code??'unknown').slice(0,100),results:[]});throw Error('Commons query rejected: '+String(data.error.code??'unknown').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100))}
 await onSearchEvidence({query:actualQuery,fetchedAt:new Date().toISOString(),results:Object.values(data.query?.pages??{}).slice(0,12).map(p=>({title:p.title,license:plain(p.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value),width:p.imageinfo?.[0]?.width,height:p.imageinfo?.[0]?.height,mime:p.imageinfo?.[0]?.mime}))});
 for(const p of Object.values(data.query?.pages??{}).slice(0,12)){
  if(!terms.some(t=>plain(p.title).toLowerCase().includes(t.replace(/s$/,''))))continue;
  const info=p.imageinfo?.[0],m=info?.extmetadata??{},license=plain(m.LicenseShortName?.value),url=info?.thumburl??info?.url;
  const subjectEvidence=plain(p.title+' '+(m.ImageDescription?.value??'')).toLowerCase();
  if(!terms.every(t=>subjectEvidence.includes(t.replace(/s$/,'')))||(/\bportrait\b/.test(subjectEvidence)&&!terms.includes('portrait')))continue;
  if(!info||!publicCommonsImageUrl(url)||!publicCommonsUrl(info.descriptionurl,'commons.wikimedia.org')||!(['CC0','Public domain'].includes(license)||attributionEnabled&&creditedLicense(license,plain(m.Artist?.value),plain(m.LicenseUrl?.value)))||!['image/jpeg','image/png'].includes(info.thumbmime??info.mime)||info.width<900||info.height<600||info.width>20000||info.height>20000)continue;
  const mime=info.thumbmime??info.mime,bytes=await limitedBytes(await request(url),8*1024*1024);
  if(!photoBytes(bytes,mime))throw Error('Invalid Commons image bytes');
  const sha256=imageHash(bytes),asset={id:'commons-'+sha256,sha256,provider:'wikimedia-commons',generated:false,title:plain(p.title).slice(0,500),description:plain(m.ImageDescription?.value).slice(0,900),author:plain(m.Artist?.value).slice(0,1000),license,licenseUrl:plain(m.LicenseUrl?.value).slice(0,500),sourceUrl:info.descriptionurl,downloadUrl:url,mime,width:info.thumbwidth??info.width,height:info.thumbheight??info.height,fetchedAt:new Date().toISOString(),query,rightsStatus:'AUTHOR_REVIEW_REQUIRED'};
  if(license==='CC BY 4.0'){asset.attributionRequired=true;asset.attribution=asset.title+' — '+asset.author+'. '+asset.license+' ('+asset.licenseUrl+'); '+asset.sourceUrl+'. Кадрирование и цветовая адаптация при экспорте: Persona.';asset.creditNotice=plain(m.Credit?.value).slice(0,1000);asset.copyrightNotice=plain(m.Copyright?.value).slice(0,1000)}
  if(!validCommonsAsset(asset))continue;
  const file=join(cache,sha256+(mime==='image/jpeg'?'.jpg':'.png'));
  try{await writeFile(file,bytes,{flag:'wx'})}catch(error){if(error.code!=='EEXIST')throw error;const old=await readCommonsImage(cache,asset);if(imageHash(old.bytes)!==sha256)throw Error('Cached image hash changed')}
  assets.push(asset);if(assets.length>=4)break;
 }
 if(assets.length)break;
 }
 return assets;
}
export async function readCommonsImage(cache,asset){
 if(!cache||!validCommonsAsset(asset))throw Error('Invalid source image manifest');
 const file=join(cache,asset.sha256+(asset.mime==='image/jpeg'?'.jpg':'.png')),s=await lstat(file);
 if(!s.isFile()||s.isSymbolicLink()||s.size>8*1024*1024)throw Error('Invalid source image');
 const bytes=await readFile(file);if(imageHash(bytes)!==asset.sha256||!photoBytes(bytes,asset.mime))throw Error('Source image hash mismatch');
 return {bytes,mime:asset.mime};
}
// Explicitly reviewed Images API models; unknown/retired values never reach the paid endpoint.
const imageModels=new Set(['gpt-image-1-mini','gpt-image-1.5','gpt-image-2','gpt-image-2-2026-04-21',
 'gpt-image-2.5-sunburst','gpt-image-2.5-sunburst-2026-09-08','gpt-image-2.5-flare','gpt-image-2.5-flare-2026-09-08',
 'gpt-image-2.6-sunburst','gpt-image-2.6-flare','chatgpt-image-latest']);
function pngCrc(bytes){
 let crc=0xffffffff;
 for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 return (crc^0xffffffff)>>>0;
}
/** Check framing, CRCs and bounded scanlines. Browser decode remains authoritative before storage. */
function validProviderPng(base64){
 if(typeof base64!=='string'||base64.length%4||!/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(base64))return false;
 const png=Buffer.from(base64,'base64');
 if(png.length<1024||png.toString('base64')!==base64)return false;
 let offset=8,header=null,ended=false,palette=false;const compressed=[];
 while(offset+12<=png.length){
  const length=png.readUInt32BE(offset),end=offset+12+length;
  if(end>png.length)return false;
  const type=png.toString('ascii',offset+4,offset+8),data=png.subarray(offset+8,end-4);
  if(pngCrc(png.subarray(offset+4,end-4))!==png.readUInt32BE(end-4))return false;
  if(!header&&type!=='IHDR')return false;
  if(type==='IHDR'){
   if(header||length!==13||data.readUInt32BE(0)!==1024||data.readUInt32BE(4)!==1536||data[10]||data[11]||data[12]>1)return false;
   header=data;
  }else if(type==='PLTE'){
   if(!length||length>768||length%3||compressed.length)return false;palette=true;
  }else if(type==='IDAT')compressed.push(data);
  else if(type==='IEND'){if(length||end!==png.length)return false;ended=true;break}
  else if(!/^[a-z]/.test(type))return false; // Unknown critical chunks cannot be decoded safely.
  offset=end;
 }
 if(!header||!ended||!compressed.length)return false;
 const depth=header[8],color=header[9],channels={0:1,2:3,3:1,4:2,6:4}[color];
 if(!channels||!(color===0?[1,2,4,8,16]:color===3?[1,2,4,8]:[8,16]).includes(depth)||color===3&&!palette)return false;
 const raw=inflateSync(Buffer.concat(compressed),{maxOutputLength:13*1024*1024});
 const passes=header[12]?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]];
 let cursor=0;
 for(const [x,y,dx,dy] of passes){
  const width=Math.ceil((1024-x)/dx),height=Math.ceil((1536-y)/dy),row=Math.ceil(width*channels*depth/8)+1;
  for(let i=0;i<height;i++){if(cursor>=raw.length||raw[cursor]>4)return false;cursor+=row}
 }
 return cursor===raw.length;
}
export function carouselBackgroundPrompt({theme,index,visualDirection}){
 if(typeof theme!=='string'||!theme.trim()||theme.length>400||!Number.isInteger(index)||index<0||index>11)
  throw Error('Invalid carousel background request');
 if(visualDirection!==undefined&&(typeof visualDirection!=='string'||!visualDirection.trim()||visualDirection.length>350))throw Error('Invalid slide visual direction');
 const libraryId=config.sequence[index%config.sequence.length];
 return {libraryId,prompt:config.basePrompt+' Theme (context only, never render these words): '+theme.trim()+'. Scene: '+(visualDirection?.trim()||config.library[libraryId].scene)+'.'};
}
export function carouselBackgroundStatus(env=process.env){
 const selected=env.PERSONA_CAROUSEL_IMAGE_MODEL??config.model,model=imageModels.has(selected)?selected:null;
 const configured=typeof env.OPENAI_API_KEY==='string'&&Boolean(env.OPENAI_API_KEY.trim());
 return {provider:'openai',model,configured,paidConsentRequired:true,
  status:model&&configured?'NEEDS_CONSENT':'BLOCKED',
  code:!model?'IMAGE_MODEL_UNSUPPORTED':configured?'PAID_CONSENT_REQUIRED':'IMAGE_PROVIDER_NOT_CONFIGURED'};
}
export async function generateCarouselBackground(request,{env=process.env,fetchImpl=fetch}={}){
 const local={source:'library',...carouselBackgroundPrompt(request)};
 const status=carouselBackgroundStatus(env);
 if(!status.model)return {...local,status:'BLOCKED',code:status.code,warning:'BLOCKED: модель генерации не поддерживается. Проверьте PERSONA_CAROUSEL_IMAGE_MODEL. Генерация не выполнена.'};
 if(!status.configured)return {...local,status:'BLOCKED',code:'IMAGE_PROVIDER_NOT_CONFIGURED',warning:'BLOCKED: ключ OpenAI не настроен. Доступны локальная библиотека и собственный архив; генерация не выполнена.'};
 if(request.paidConsent!==true)return {...local,status:'BLOCKED',code:'PAID_CONSENT_REQUIRED',warning:'BLOCKED: необходимо отдельное разрешение на один платный запрос. Генерация не выполнена.'};
 try{
  const response=await fetchImpl('https://api.openai.com/v1/images/generations',{
   method:'POST',headers:{Authorization:'Bearer '+env.OPENAI_API_KEY,'Content-Type':'application/json'},
   signal:AbortSignal.timeout(120000),body:JSON.stringify({model:status.model,prompt:local.prompt,n:1,size:'1024x1536',quality:'medium',output_format:'png'})
  });
  if(!response.ok)throw Error('provider_http_'+response.status);
  // Bounded even when an upstream proxy omits Content-Length.
  const reader=response.body.getReader();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>20*1024*1024)throw Error('provider_response_too_large');chunks.push(value)}}finally{await reader.cancel().catch(()=>{})}
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8')),pngBase64=data?.data?.[0]?.b64_json;
  if(!validProviderPng(pngBase64))
   throw Error('provider_image_invalid');
  return {status:'READY',source:'openai',...carouselBackgroundPrompt(request),pngBase64,model:status.model,createdAt:new Date().toISOString()};
 }catch{
  // Do not forward response bodies, URLs with secrets, or provider exception text.
  return {...local,status:'BLOCKED',code:'IMAGE_PROVIDER_FAILED',warning:'BLOCKED: генерация OpenAI недоступна или вернула неверное изображение. Доступны локальная библиотека и собственный архив; генерация не выполнена.'};
 }
}
