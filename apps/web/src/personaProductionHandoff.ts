import {importFreshResearchCarousel,type ResearchPacket} from './personaResearchCarousel';
import {validatePost} from './personaEditorialModel';
import {productionBackground,prepareEditorialBackgrounds} from './personaProductionCarousel';
import {personaWorkerUrl} from './personaWorkerUrl';
import {personaSha256} from './personaBrowserIntegrity';
import {readEditorialImageByRef,saveEditorialImage} from './personaEditorialMedia';
import {validOfficialFilmSource,type CinematicBackground} from './personaEditorialBackgrounds';
type SourcePhoto={id:string;sha256:string;provider:string;generated:boolean;sourceUrl:string;downloadUrl:string;title:string;author:string;license:string;licenseUrl?:string;fetchedAt:string;mime:string;query?:string;filmTitle?:string;sourcePageSha256?:string;rightsStatus?:string;usageCheck?:Record<string,unknown>;width?:number;height?:number};
type Handoff={id:string;sha256:string;status:string;draft:{summary?:string;draft?:Record<string,unknown>;imageAssets?:SourcePhoto[]}};
export function sourcePhotoBackground(postId:string,a:SourcePhoto):CinematicBackground{
 const safe=(value:string,host:string)=>{try{const u=new URL(value);return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password&&!u.port}catch{return false}};
 if(a.provider==='official-film-publicity'){
  if(a.generated!==false||!/^[a-f0-9]{64}$/.test(a.sha256)||a.id!=='official-'+a.sha256||!validOfficialFilmSource(a.sourceUrl,a.downloadUrl,a.filmTitle)||!/^[a-f0-9]{64}$/.test(a.sourcePageSha256??'')||a.rightsStatus!=='PUBLICATION_PERMISSION_UNCONFIRMED'||a.usageCheck?.scope!=='private-author-review-only'||a.license!=='Copyrighted publicity material'||!['image/jpeg','image/png'].includes(a.mime)||!Number.isFinite(Date.parse(a.fetchedAt)))throw Error('Непроверенное происхождение фотографии');
  return {libraryId:'empty-stage',...((a.width??0)>0&&(a.height??0)>(a.width??0)&&/\bposter\b/i.test(a.title)?{fit:'contain' as const}:{}),generatedRef:postId+'/bg-official-'+a.sha256.slice(0,24),sha256:a.sha256,provenance:{provider:'official-film-publicity',model:'Official film publicity',prompt:a.query?.trim()||a.title,createdAt:a.fetchedAt,generated:false,sourceUrl:a.sourceUrl,downloadUrl:a.downloadUrl,author:a.author,license:a.license,licenseUrl:a.licenseUrl,filmTitle:a.filmTitle,sourcePageSha256:a.sourcePageSha256,rightsStatus:a.rightsStatus,usageCheck:a.usageCheck}};
 }
 if(a.provider!=='wikimedia-commons'||a.generated!==false||!/^[a-f0-9]{64}$/.test(a.sha256)||a.id!=='commons-'+a.sha256||!['CC0','Public domain'].includes(a.license)||!safe(a.sourceUrl,'commons.wikimedia.org')||!safe(a.downloadUrl,'upload.wikimedia.org')||!['image/jpeg','image/png'].includes(a.mime)||!a.query?.trim()||!Number.isFinite(Date.parse(a.fetchedAt)))throw Error('Непроверенное происхождение фотографии');
 return {libraryId:'empty-stage',generatedRef:postId+'/bg-commons-'+a.sha256.slice(0,24),sha256:a.sha256,provenance:{provider:'wikimedia-commons',model:'MediaWiki imageinfo',prompt:a.query,createdAt:a.fetchedAt,generated:false,sourceUrl:a.sourceUrl,downloadUrl:a.downloadUrl,author:a.author,license:a.license,licenseUrl:a.licenseUrl,rightsStatus:'AUTHOR_REVIEW_REQUIRED'}};
}
/** Adapter for completed local producer output. All source/author gates remain false. */
export function importProductionHandoff(raw:unknown){
 const x=raw as Handoff;
 if(!x||x.status!=='UNCONFIRMED'||!/^[-a-zA-Z0-9]{1,80}$/.test(x.id)||!/^[a-f0-9]{64}$/.test(x.sha256))throw Error('Не подтверждён результат производства');
 const p=x.draft?.draft;if(!p||!Array.isArray(p.slides))throw Error('Производитель ещё не подготовил слайды');
 // Older producer receipts can be structurally valid while a JSON grammar cut
 // explanatory text at its character ceiling. Preserve the evidence, not a broken export.
 if(p.slides.some((s:Record<string,unknown>)=>typeof s.body==='string'&&s.body.trim().length>=110&&s.body.length<=120&&!/[.!?…][»”"')\]]?$/u.test(s.body.trim())))throw Error('Оборванное пояснение производителя: требуется законченная короткая фраза');
 const global=Array.isArray(p.sourceUrls)?p.sourceUrls:[];
 const slides=p.slides.map((v:Record<string,unknown>)=>{
  const sources=Array.isArray(v.sources)?v.sources:(Array.isArray(v.sourceUrls)?v.sourceUrls:global).map(url=>({title:String(url),url}));
  // Never discard supplied evidence because an unconfirmed model labelled the
  // whole slide as opinion. Mixed fact/opinion still requires source review.
  return {text:typeof v.text==='string'?v.text:[v.headline,v.body].filter(Boolean).join('\n\n'),
   ...(typeof (v.visualDirection??v.assetRequirements)==='string'?{visualDirection:String(v.visualDirection??v.assetRequirements)}:{}),interpretation:v.interpretation===true&&sources.length===0,sources};
 });
 const packet={title:p.title??p.slides[0]?.headline??p.slides[0]?.text,angle:p.angle??x.draft.summary,caption:p.caption??'',slides} as ResearchPacket;
 const post=importFreshResearchCarousel('editorial-local-'+x.sha256.slice(0,32),JSON.stringify(packet),undefined,undefined,{allowEmptyCaption:true});
 if((p.presentation as {creamLowerPanel?:string}|undefined)?.creamLowerPanel==='light')post.slides.forEach(slide=>{slide.creamPanel='light'});
 if(typeof p.publicationDate==='string')post.scheduledDate=p.publicationDate;
 post.research={...post.research!,provider:'local-worker',production:{id:x.id,sha256:x.sha256},...(typeof p.musicProposal==='string'&&p.musicProposal.length<=1200?{musicProposal:p.musicProposal}:{})};validatePost(post);return post;
}
export async function prepareProductionHandoff(raw:unknown){
 const post=importProductionHandoff(raw),p=(raw as Handoff).draft.draft!;
 const handoff=raw as Handoff;
 for(const [i,slide] of post.slides.entries()){
  const id=(p.slides as Record<string,unknown>[])[i].assetId;if(typeof id!=='string')continue;
  if(!id.startsWith('commons-')&&!id.startsWith('official-')){slide.background=productionBackground(post.id,id);continue}
  const a=handoff.draft.imageAssets?.find(v=>v.id===id);if(!a)throw Error('Отсутствует источник фотографии');
  const bg=sourcePhotoBackground(post.id,a),adjustments=(p.slides as Record<string,unknown>[])[i].renderAdjustments as {fit?:string;photoTreatment?:string}|undefined;
  if(adjustments){if(Object.keys(adjustments).some(k=>!['fit','photoTreatment'].includes(k))||(adjustments.fit!==undefined&&adjustments.fit!=='cover')||(adjustments.photoTreatment!==undefined&&adjustments.photoTreatment!=='cream-muted-v1'))throw Error('Непроверенные параметры обработки фотографии');if(adjustments.fit)bg.fit='cover';if(adjustments.photoTreatment)bg.photoTreatment='cream-muted-v1'}
  const existing=await readEditorialImageByRef(bg.generatedRef!);
  let blob=existing?.blob;
  if(!blob){
   const health=await fetch(personaWorkerUrl+'/health',{signal:AbortSignal.timeout(5000)});if(!health.ok)throw Error('Worker недоступен');const h=await health.json();if(typeof h.token!=='string')throw Error('Worker не подтвердил доступ');
   const response=await fetch(personaWorkerUrl+'/editorial-production/'+handoff.id+'/asset/'+a.sha256,{headers:{'X-Persona-Worker-Token':h.token},signal:AbortSignal.timeout(20000)});if(!response.ok)throw Error('Фотография недоступна');blob=await response.blob();
  }
  if(blob.size>8*1024*1024||await personaSha256(await blob.arrayBuffer())!==a.sha256)throw Error('SHA-256 фотографии не совпадает');
  // Decode before storing; hash alone is not proof of a usable image.
  const bitmap=await createImageBitmap(blob);if(bitmap.width<900||bitmap.height<600){bitmap.close();throw Error('Недостаточное разрешение фотографии')}bitmap.close();
  if(!existing)await saveEditorialImage(post.id,bg.generatedRef!.split('/')[1],new File([blob],a.id+(a.mime==='image/png'?'.png':'.jpg'),{type:a.mime}));
  slide.background=bg;
 }
 validatePost(post);return prepareEditorialBackgrounds(post);
}
