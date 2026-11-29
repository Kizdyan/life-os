import {importFreshResearchCarousel,type ResearchPacket} from './personaResearchCarousel';
import {validatePost} from './personaEditorialModel';
import {productionBackground,prepareEditorialBackgrounds} from './personaProductionCarousel';
type Handoff={id:string;sha256:string;status:string;draft:{summary?:string;draft?:Record<string,unknown>}};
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
 if(typeof p.publicationDate==='string')post.scheduledDate=p.publicationDate;
 post.research={...post.research!,provider:'local-worker',production:{id:x.id,sha256:x.sha256},...(typeof p.musicProposal==='string'&&p.musicProposal.length<=1200?{musicProposal:p.musicProposal}:{})};validatePost(post);return post;
}
export async function prepareProductionHandoff(raw:unknown){
 const post=importProductionHandoff(raw),p=(raw as Handoff).draft.draft!;
 post.slides=post.slides.map((slide,i)=>{const asset=(p.slides as Record<string,unknown>[])[i].assetId;
  return typeof asset==='string'?{...slide,background:productionBackground(post.id,asset)}:slide});
 validatePost(post);return prepareEditorialBackgrounds(post);
}
