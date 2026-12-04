import backgrounds from '../../../config/carousel-backgrounds.json';
import type {CinematicBackground} from './personaEditorialBackgrounds';
import {personaSha256} from './personaBrowserIntegrity';
import content from '../../../config/carousel-fridge-hum.json';
import images from '../public/carousel-backgrounds/fridge-hum-v1/provenance.json';
import {importResearchCarousel} from './personaResearchCarousel';
import {hierarchyCopy} from './personaEditorialTypography';
import {readEditorialImageByRef,saveEditorialImage} from './personaEditorialMedia';
import type {EditorialPost} from './personaEditorialModel';
export const FRIDGE_HUM_ID=content.id;
export const fridgeHumSourceAudit=content.sourceAudit;
export function fridgeHumSourceEvidence(post:EditorialPost){
 const signature=(p:EditorialPost)=>JSON.stringify([p.title,p.topic,p.caption,p.slides.map(s=>[s.id,s.text]),
  p.research?.sourceItems.map(s=>[s.slideId,s.title,s.url])]);
 return {status:signature(post)===signature(createFridgeHumCarousel())?'MATCHES_CHECKED_COPY':'NEEDS_RECHECK',
  checkedCopyId:FRIDGE_HUM_ID,audit:fridgeHumSourceAudit,authorApprovalGranted:false};
}

/** A real authored production draft, not approved copy and not a V14 replacement. */
export function createFridgeHumCarousel(now?:string):EditorialPost{
 const post=importResearchCarousel(content.id,JSON.stringify(content.research),now);
 return {...post,fontPreset:'cormorant-inter',approvals:{...post.approvals,textApproved:false,designApproved:false},
  slides:post.slides.map((slide,i)=>{
   const h={kicker:'',...content.hierarchy[i]},asset=images[i];
   if(hierarchyCopy(h)!==slide.text)throw Error('Production copy differs from sourced research');
   return {...slide,...h,background:{libraryId:'empty-stage',generatedRef:post.id+'/bg-fridge-'+asset.sha256.slice(0,24),sha256:asset.sha256,
    provenance:{provider:'codex-imagegen',model:asset.model,prompt:asset.prompt,createdAt:asset.createdAt}}};
  })};
}

/** Import actual new tool-generated images into the existing immutable local media store.
 * This performs local asset reads, NOT a live image-provider request. */
export async function prepareFridgeHumCarousel(post=createFridgeHumCarousel()):Promise<EditorialPost>{
 return prepareEditorialBackgrounds(post);
}
/** Reuse only catalogued illustrations with exact recorded provenance, not film stills. */
export function productionBackground(postId:string,assetId:string):CinematicBackground{
 if(assetId.startsWith('library-')){const id=assetId.slice(8);if(!Object.hasOwn(backgrounds.library,id))throw Error('Unknown production image');return {libraryId:id as CinematicBackground['libraryId']}}
 const match=/^fridge-([1-7])$/.exec(assetId);if(!match)throw Error('Unknown production image');
 const asset=images[Number(match[1])-1];
 // Recorded after viewing these exact catalogued originals. This is asset crop
 // metadata, not a generated image or a per-publication layout override.
 const focus=[{x:.77,y:.73},{x:.72,y:.54},{x:.83,y:.49},{x:.76,y:.65},{x:.87,y:.40},{x:.82,y:.75},{x:.80,y:.80}][Number(match[1])-1];
 return {libraryId:'empty-stage' as const,generatedRef:postId+'/bg-fridge-'+asset.sha256.slice(0,24),sha256:asset.sha256,focalPoint:focus,
  provenance:{provider:'codex-imagegen' as const,model:asset.model,prompt:asset.prompt,createdAt:asset.createdAt}};
}
export async function prepareEditorialBackgrounds(post:EditorialPost):Promise<EditorialPost>{
 for(const [i,slide] of post.slides.entries()){
  const bg=slide.background;if(!bg?.generatedRef)continue;
  if(['wikimedia-commons','official-film-publicity'].includes(bg.provenance?.provider??'')){
   const stored=await readEditorialImageByRef(bg.generatedRef);if(!stored||await personaSha256(await stored.blob.arrayBuffer())!==bg.sha256)throw Error('Сохранённая фотография отсутствует или изменена');continue;
  }
  const asset=images.find(a=>a.sha256===bg.sha256);if(!asset)throw Error('Unknown production image hash');
  const response=await fetch('/carousel-backgrounds/fridge-hum-v1/'+asset.file);
  if(!response.ok)throw Error('Не найдена иллюстрация '+(i+1));
  const blob=await response.blob();
  const digest=await personaSha256(await blob.arrayBuffer());
  if(digest!==asset.sha256)throw Error('SHA-256 иллюстрации '+(i+1)+' не совпадает');
  const existing=await readEditorialImageByRef(bg.generatedRef!);
  if(existing){
   const stored=await personaSha256(await existing.blob.arrayBuffer());
   if(stored!==digest)throw Error('Сохранённая иллюстрация изменена; оригинал не перезаписан');
  }else await saveEditorialImage(post.id,bg.generatedRef!.split('/')[1],new File([blob],asset.file,{type:'image/jpeg'}));
 }
 return post;
}
