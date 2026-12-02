import config from '../../../config/carousel-backgrounds.json';
/** Generated images have their own immutable namespace, never an author's archive label. */
export function isGeneratedBackgroundRef(ref:string):boolean{return /\/bg-[A-Za-z0-9-]+$/.test(ref)}
export type CinematicBackground={libraryId:keyof typeof config.library;generatedRef?:string;sha256?:string;fit?:'cover'|'contain';focalPoint?:{x:number;y:number};provenance?:{provider:'openai'|'codex-imagegen'|'wikimedia-commons'|'official-film-publicity';model:string;prompt:string;createdAt:string;generated?:false;sourceUrl?:string;downloadUrl?:string;author?:string;license?:string;licenseUrl?:string;rightsStatus?:string;filmTitle?:string;sourcePageSha256?:string;usageCheck?:Record<string,unknown>}};
export function libraryBackground(index:number):CinematicBackground{
 return {libraryId:config.sequence[index%config.sequence.length] as CinematicBackground['libraryId']};
}
export function backgroundAssetUrl(background:CinematicBackground):string{
 return '/carousel-backgrounds/v1/'+config.library[background.libraryId].file;
}
export function validCinematicBackground(value:unknown):value is CinematicBackground{
 if(!value||typeof value!=='object')return false;
 const b=value as CinematicBackground;
 if(b.fit!==undefined&&!['cover','contain'].includes(b.fit))return false;
 if(b.focalPoint!==undefined&&(!b.focalPoint||!Number.isFinite(b.focalPoint.x)||!Number.isFinite(b.focalPoint.y)||b.focalPoint.x<0||b.focalPoint.x>1||b.focalPoint.y<0||b.focalPoint.y>1))return false;
 if(b.provenance&&(!b.generatedRef||!['openai','codex-imagegen','wikimedia-commons','official-film-publicity'].includes(b.provenance.provider)||typeof b.provenance.model!=='string'||!b.provenance.model.trim()||b.provenance.model.length>80||typeof b.provenance.prompt!=='string'||!b.provenance.prompt.trim()||b.provenance.prompt.length>2000||!Number.isFinite(Date.parse(b.provenance.createdAt))))return false;
 if(b.provenance?.provider==='wikimedia-commons'&&(b.provenance.generated!==false||!['CC0','Public domain'].includes(b.provenance.license??'')||!/^https:\/\/commons\.wikimedia\.org\/wiki\//.test(b.provenance.sourceUrl??'')))return false;
 if(b.provenance?.provider==='official-film-publicity'){
  const p=b.provenance,safe=(value:string|undefined,host:string)=>{try{const u=new URL(value??'');return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password&&!u.port}catch{return false}};
  if(p.generated!==false||p.license!=='Copyrighted publicity material'||p.rightsStatus!=='PUBLICATION_PERMISSION_UNCONFIRMED'||p.usageCheck?.scope!=='private-author-review-only'||!p.filmTitle?.trim()||!/^[a-f0-9]{64}$/.test(p.sourcePageSha256??'')||!safe(p.sourceUrl,'www.lionsgatepublicity.com')||!/^\/theatrical\/[a-z0-9-]+$/.test(new URL(p.sourceUrl!).pathname)||!safe(p.downloadUrl,'lionsgate.brightspotcdn.com')||new URL(p.sourceUrl!).pathname!=='/theatrical/'+p.filmTitle.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''))return false;
 }
 return Object.hasOwn(config.library,b.libraryId)&&
  (b.generatedRef===undefined?b.sha256===undefined:
   typeof b.generatedRef==='string'&&/^[-A-Za-z0-9]{3,75}\/[-A-Za-z0-9]{3,75}$/.test(b.generatedRef)&&
   typeof b.sha256==='string'&&/^[a-f0-9]{64}$/.test(b.sha256));
}
