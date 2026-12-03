import config from '../../../config/carousel-backgrounds.json';
/** Same reviewed provider registry as server discovery; CDN alone never proves work identity. */
export function validOfficialFilmSource(sourceUrl:string|undefined,downloadUrl:string|undefined,title:string|undefined):boolean{
 if(!title?.trim())return false;
 const slug=title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/['’]/g,'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 try{const source=new URL(sourceUrl??''),image=new URL(downloadUrl??'');return Boolean(slug&&source.protocol==='https:'&&image.protocol==='https:'&&!source.username&&!source.password&&!source.port&&!image.username&&!image.password&&!image.port&&config.officialSources.some(p=>source.href===p.origin+p.pathPrefix+slug&&p.assetHosts.includes(image.hostname)))}catch{return false}
}
/** Generated images have their own immutable namespace, never an author's archive label. */
export function isGeneratedBackgroundRef(ref:string):boolean{return /\/bg-[A-Za-z0-9-]+$/.test(ref)}
export type CinematicBackground={photoTreatment?:'cream-muted-v1';libraryId:keyof typeof config.library;generatedRef?:string;sha256?:string;fit?:'cover'|'contain';focalPoint?:{x:number;y:number};provenance?:{provider:'openai'|'codex-imagegen'|'wikimedia-commons'|'official-film-publicity';model:string;prompt:string;createdAt:string;generated?:false;sourceUrl?:string;downloadUrl?:string;author?:string;license?:string;licenseUrl?:string;rightsStatus?:string;filmTitle?:string;sourcePageSha256?:string;usageCheck?:Record<string,unknown>}};
export function libraryBackground(index:number):CinematicBackground{
 return {libraryId:config.sequence[index%config.sequence.length] as CinematicBackground['libraryId']};
}
export function backgroundAssetUrl(background:CinematicBackground):string{
 return '/carousel-backgrounds/v1/'+config.library[background.libraryId].file;
}
export function validCinematicBackground(value:unknown):value is CinematicBackground{
 if(!value||typeof value!=='object')return false;
 const b=value as CinematicBackground;
 if(b.photoTreatment!==undefined&&b.photoTreatment!=='cream-muted-v1')return false;
 if(b.fit!==undefined&&!['cover','contain'].includes(b.fit))return false;
 if(b.focalPoint!==undefined&&(!b.focalPoint||!Number.isFinite(b.focalPoint.x)||!Number.isFinite(b.focalPoint.y)||b.focalPoint.x<0||b.focalPoint.x>1||b.focalPoint.y<0||b.focalPoint.y>1))return false;
 if(b.provenance&&(!b.generatedRef||!['openai','codex-imagegen','wikimedia-commons','official-film-publicity'].includes(b.provenance.provider)||typeof b.provenance.model!=='string'||!b.provenance.model.trim()||b.provenance.model.length>80||typeof b.provenance.prompt!=='string'||!b.provenance.prompt.trim()||b.provenance.prompt.length>2000||!Number.isFinite(Date.parse(b.provenance.createdAt))))return false;
 if(b.provenance?.provider==='wikimedia-commons'&&(b.provenance.generated!==false||!['CC0','Public domain'].includes(b.provenance.license??'')||!/^https:\/\/commons\.wikimedia\.org\/wiki\//.test(b.provenance.sourceUrl??'')))return false;
 if(b.provenance?.provider==='official-film-publicity'){
  const p=b.provenance;
  if(p.generated!==false||p.license!=='Copyrighted publicity material'||p.rightsStatus!=='PUBLICATION_PERMISSION_UNCONFIRMED'||p.usageCheck?.scope!=='private-author-review-only'||!p.filmTitle?.trim()||!/^[a-f0-9]{64}$/.test(p.sourcePageSha256??'')||!validOfficialFilmSource(p.sourceUrl,p.downloadUrl,p.filmTitle))return false;
 }
 return Object.hasOwn(config.library,b.libraryId)&&
  (b.generatedRef===undefined?b.sha256===undefined:
   typeof b.generatedRef==='string'&&/^[-A-Za-z0-9]{3,75}\/[-A-Za-z0-9]{3,75}$/.test(b.generatedRef)&&
   typeof b.sha256==='string'&&/^[a-f0-9]{64}$/.test(b.sha256));
}
