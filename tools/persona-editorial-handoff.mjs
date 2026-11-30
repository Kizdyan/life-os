/** Read completed carousel artifacts only. Never starts or modifies a producer. */
import {readdir,lstat,readFile} from 'node:fs/promises';import {join} from 'node:path';import {createHash} from 'node:crypto';
import {readCommonsImage,editorialImageCache} from './persona-carousel-backgrounds.mjs';
export async function readEditorialProductionAsset(env,id,sha256){
 if(!/^[a-f0-9-]{36}-[A-Za-z0-9_-]{1,80}$/.test(id)||!/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid production asset');
 const inbox=await readEditorialHandoffs(env.PERSONA_EDITORIAL_HANDOFF_DIR),item=inbox.items.find(i=>i.id===id&&i.status==='UNCONFIRMED');
 const asset=item?.draft?.imageAssets?.find(a=>a.sha256===sha256&&item.draft.draft?.slides?.some(s=>s.assetId===a.id));
 if(!asset)throw Error('Asset is not bound to a verified producer receipt');
 return readCommonsImage(editorialImageCache(env),asset);
}
async function bounded(path){const s=await lstat(path);if(!s.isFile()||s.size>128*1024)throw Error('Invalid handoff artifact');return readFile(path,'utf8')}
export async function readEditorialHandoffs(root){
 if(!root)return {version:1,status:'NOT_CONFIGURED',items:[]};
 const info=await lstat(root);if(!info.isDirectory()||info.isSymbolicLink())throw Error('Invalid handoff root');
 const names=await readdir(root);if(names.length>500)throw Error('Handoff directory too large');const items=[];
 for(const name of names.filter(n=>/^[a-f0-9-]{36}-[A-Za-z0-9_-]{1,80}$/.test(n)).sort()){
  const dir=join(root,name),s=await lstat(dir);if(!s.isDirectory()||s.isSymbolicLink())continue;
  try{
   const raw=await bounded(join(dir,'draft.json')),draft=JSON.parse(raw);if(draft.target!=='carousel')continue;
   let receipt,producerReceipt=false;try{receipt=JSON.parse(await bounded(join(dir,'producer-receipt.json')));producerReceipt=true}catch(error){if(error.code!=='ENOENT')throw error;receipt=JSON.parse(await bounded(join(dir,'execution.json')))}
   if(draft.status!=='UNCONFIRMED_LOCAL_DRAFT'||draft.approved!==false||draft.published!==false||receipt.kind!=='LOCAL_UNCONFIRMED_DRAFT'||!(producerReceipt?receipt.status==='READY_FOR_RENDER'&&receipt.technicalStatus==='WRITER_COMPLETED'&&receipt.approved===false&&receipt.published===false:receipt.status==='PASS')||JSON.stringify(JSON.parse(receipt.stdout))!==JSON.stringify(draft.value))throw Error('Unverified handoff receipt');
   const sha256=createHash('sha256').update(raw).digest('hex');
   if((producerReceipt||receipt.artifacts?.length)&&!receipt.artifacts?.some(a=>a.path==='draft.json'&&a.sha256===sha256))throw Error('Handoff artifact changed');
   const p=draft.value?.draft;
   if(Array.isArray(p?.slides)&&p.slides.some(s=>typeof s.body==='string'&&s.body.trim().length>=110&&s.body.length<=120&&!/[.!?…][»”"')\]]?$/u.test(s.body.trim())))throw Error('Severed producer copy');
   let productionStage=producerReceipt?'DRAFT_READY_FOR_RENDER':'LEGACY_OR_FINAL_RECEIPT';
   if(producerReceipt){try{const final=JSON.parse(await bounded(join(dir,'execution.json')));if(final.stdout!==receipt.stdout||!final.artifacts?.some(a=>a.path==='draft.json'&&a.sha256===sha256))throw Error('Final receipt does not match producer');if(final.technicalStatus==='FAILED')productionStage='EXPORT_FAILED';else if(final.technicalStatus==='COMPLETED'&&final.productionExport)productionStage=final.visualStatus==='AUTHOR_REVIEW_REQUIRED'?'AWAITING_AUTHOR_REVIEW':'EXPORT_COMPLETE_NEEDS_REVISION'}catch(error){if(error.code!=='ENOENT')throw error}}
   const blockers=['SOURCE_REVIEW_REQUIRED','AUTHOR_REVIEW_REQUIRED'];
   if(!p?.caption?.trim())blockers.push('CAPTION_MISSING');
   if(!Array.isArray(p?.slides)||p.slides.length<5)blockers.push('SLIDES_INCOMPLETE');
   // A text requirement, prompt or assetStatus flag is not delivered image bytes.
   blockers.push('IMAGE_ASSETS_NOT_VERIFIED','MUSIC_SELECTION_NOT_VERIFIED');
   items.push({id:name,sha256,status:'UNCONFIRMED',productionStage,blockers,draft:draft.value});
  }catch(e){if(e.code!=='ENOENT')items.push({id:name,status:'INCOMPLETE_OR_INVALID'});}
 }
 return {version:1,status:'READ_ONLY',capabilities:{producerReceipts:true},items};
}
