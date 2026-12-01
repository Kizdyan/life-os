/** Read completed carousel artifacts only. Never starts or modifies a producer. */
import {readdir,lstat,readFile} from 'node:fs/promises';import {join,resolve,dirname,basename} from 'node:path';import {createHash} from 'node:crypto';
import {readCommonsImage,editorialImageCache} from './persona-carousel-backgrounds.mjs';
export async function readEditorialProductionAsset(env,id,sha256){
 if(!/^[a-f0-9-]{36}-[A-Za-z0-9_-]{1,80}$/.test(id)||!/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid production asset');
 const inbox=await readEditorialHandoffs(env.PERSONA_EDITORIAL_HANDOFF_DIR),item=inbox.items.find(i=>i.id===id&&i.status==='UNCONFIRMED');
 const asset=item?.draft?.imageAssets?.find(a=>a.sha256===sha256&&item.draft.draft?.slides?.some(s=>s.assetId===a.id));
 if(!asset)throw Error('Asset is not bound to a verified producer receipt');
 return readCommonsImage(editorialImageCache(env),asset);
}
async function bounded(path){const s=await lstat(path);if(!s.isFile()||s.size>128*1024)throw Error('Invalid handoff artifact');return readFile(path,'utf8')}
/** Version-bound external feedback is evidence, never an author's approval. */
export async function readIndependentEditorialFeedback(directory,sha256,publicationDate){
 let f;try{f=JSON.parse(await bounded(join(directory,'independent-editorial-feedback.json')))}catch(error){if(error.code==='ENOENT')return null;throw error}
 if(f.version!==1||f.kind!=='independent-editorial-feedback'||f.producerSha256!==sha256||f.publicationDate!==publicationDate||f.status!=='NEEDS_REVISION'||f.approved!==false||f.published!==false||!/^https:\/\/github\.com\/Kizdyan\/life-os\/pull\/233#issuecomment-\d+$/.test(f.sourceUrl??'')||!Array.isArray(f.remarks)||!f.remarks.length||f.remarks.length>8||f.remarks.some(r=>typeof r!=='string'||!r.trim()||r.length>600))throw Error('Independent feedback does not match this producer version');
 return f;
}
/** Technical export evidence only, never source/artistic or author approval. */
export async function verifyEditorialProductionExport(directory,{id,sha256}){
 const out=join(directory,'export'),post=JSON.parse(await bounded(join(out,'draft.json'))),qa=JSON.parse(await bounded(join(out,'browser-QA.json'))),summary=JSON.parse(await bounded(join(out,'visual-review-summary.json')));
 if(post.research?.production?.id!==id||post.research?.production?.sha256!==sha256||qa.handoffId!==id||post.slides?.length!==5||['topic','content','design','textApproved','designApproved'].some(k=>post.approvals?.[k]===true))throw Error('Export producer identity mismatch');
 if(qa.previewMatchesExport!==true||qa.paidRequests!==0||qa.authorApprovalsUnchanged!==true||qa.publicationBlocked!==true||!Array.isArray(qa.sha256)||qa.sha256.length!==5||summary.slidesReviewed!==5||!['AUTHOR_REVIEW_REQUIRED','NEEDS_REVISION'].includes(summary.status)||summary.approved!==false||summary.published!==false)throw Error('Export QA incomplete');
 for(let i=1;i<=5;i++){const file='slide-'+String(i).padStart(2,'0')+'.png',path=join(out,file),s=await lstat(path);if(!s.isFile()||s.isSymbolicLink()||s.size>16*1024*1024)throw Error('Export PNG invalid');const bytes=await readFile(path);if(bytes.length<24||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.readUInt32BE(16)!==1080||bytes.readUInt32BE(20)!==1350||createHash('sha256').update(bytes).digest('hex')!==qa.sha256.find(a=>a.file===file)?.sha256)throw Error('Export PNG hash or dimensions changed')}
 return {status:summary.status,pngsVerified:5,previewMatchesExport:true,authorApproved:false,publicationAllowed:false};
}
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
   let productionStage=producerReceipt?'DRAFT_READY_FOR_RENDER':'LEGACY_OR_FINAL_RECEIPT',exportVerification,supersededBy;
   let final;
   if(producerReceipt){try{final=JSON.parse(await bounded(join(dir,'execution.json')));if(final.stdout!==receipt.stdout||!final.artifacts?.some(a=>a.path==='draft.json'&&a.sha256===sha256))throw Error('Final receipt does not match producer');if(final.technicalStatus==='FAILED')productionStage='EXPORT_FAILED'}catch(error){if(error.code!=='ENOENT')throw error}}
   else try{const result=JSON.parse(await bounded(join(dir,'production-result.json')));if(result.approved!==false||result.published!==false)throw Error('Unexpected legacy approval');final={technicalStatus:'COMPLETED',productionExport:result.productionExport}}catch(error){if(error.code!=='ENOENT')throw error}
   if(final?.technicalStatus==='COMPLETED'&&typeof final.productionExport==='string'){
    const output=resolve(final.productionExport),target=dirname(output);
    if(basename(output)!=='export'||dirname(target)!==resolve(root))productionStage='EXPORT_EVIDENCE_INCOMPLETE';
    else if(target!==resolve(dir)){const next=basename(target);if(!/^[a-f0-9-]{36}-[A-Za-z0-9_-]{1,80}$/.test(next))throw Error('Invalid corrected producer');productionStage='SUPERSEDED_BY_CORRECTION';supersededBy=next}
    else try{exportVerification=await verifyEditorialProductionExport(dir,{id:name,sha256});productionStage=exportVerification.status==='AUTHOR_REVIEW_REQUIRED'?'AWAITING_AUTHOR_REVIEW':'EXPORT_COMPLETE_NEEDS_REVISION'}catch{productionStage='EXPORT_EVIDENCE_INCOMPLETE'}
   }
   if(p?.productionWarnings?.includes('LOCALIZED_TITLE_SOURCE_UNAVAILABLE')&&productionStage==='AWAITING_AUTHOR_REVIEW')productionStage='LOCALIZED_TITLE_SOURCE_RECHECK';
   const independentFeedback=await readIndependentEditorialFeedback(dir,sha256,p?.publicationDate);
   if(independentFeedback)productionStage='INDEPENDENT_NEEDS_REVISION';
   const blockers=['SOURCE_REVIEW_REQUIRED','AUTHOR_REVIEW_REQUIRED',...(independentFeedback?['INDEPENDENT_EDITORIAL_REVISION_REQUIRED']:[])];
   if(!p?.caption?.trim())blockers.push('CAPTION_MISSING');
   if(!Array.isArray(p?.slides)||p.slides.length<5)blockers.push('SLIDES_INCOMPLETE');
   // A text requirement, prompt or assetStatus flag is not delivered image bytes.
   blockers.push(exportVerification?'IMAGE_AUTHOR_REVIEW_REQUIRED':'IMAGE_ASSETS_NOT_VERIFIED','MUSIC_SELECTION_NOT_VERIFIED');
   items.push({id:name,sha256,status:'UNCONFIRMED',productionStage,...(supersededBy?{supersededBy}:{}),...(exportVerification?{exportVerification}:{}),blockers,draft:draft.value});
  }catch(e){if(e.code!=='ENOENT')items.push({id:name,status:'INCOMPLETE_OR_INVALID'});}
 }
 items.sort((a,b)=>Number(b.productionStage==='AWAITING_AUTHOR_REVIEW')-Number(a.productionStage==='AWAITING_AUTHOR_REVIEW')||String(a.draft?.draft?.publicationDate??'9999').localeCompare(String(b.draft?.draft?.publicationDate??'9999'))||a.id.localeCompare(b.id));
 return {version:1,status:'READ_ONLY',capabilities:{producerReceipts:true},items};
}
