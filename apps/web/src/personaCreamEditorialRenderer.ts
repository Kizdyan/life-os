import type {EditorialSlide} from './personaEditorialModel';
import {wrapEditorialText} from './personaEditorialTypography';
export const CREAM_EDITORIAL_VERSION='cream-editorial-render-v5-measured-photo-treatment';
/** Bounded source measurement, not a reconstruction of CapCut Bokeh or an artistic approval. */
export function creamPhotoTreatmentFromPixels(pixels:Uint8ClampedArray){
 if(!pixels.length||pixels.length%4)throw Error('Missing photographic measurement');
 let saturationSum=0,count=0,minLuma=1,maxLuma=0;
 for(let i=0;i<pixels.length;i+=4){if(pixels[i+3]<128)continue;const r=pixels[i]/255,g=pixels[i+1]/255,b=pixels[i+2]/255,max=Math.max(r,g,b),min=Math.min(r,g,b),luma=.2126*r+.7152*g+.0722*b;if(max>.05){saturationSum+=(max-min)/max;count++}minLuma=Math.min(minLuma,luma);maxLuma=Math.max(maxLuma,luma)}
 const meanSaturation=count?saturationSum/count:0,lumaRange=maxLuma-minLuma;
 const saturation=Number(Math.max(.55,Math.min(1,.32/Math.max(.32,meanSaturation))).toFixed(3)),contrast=lumaRange>.72?.96:1;
 return {id:'cream-muted-v1',recipeVersion:2,saturation,contrast,filter:`saturate(${saturation}) contrast(${contrast})`,measured:{meanSaturation,lumaRange},sourceBytesUnchanged:true};
}
export async function measureCreamPhotoTreatment(blob:Blob){
 const image=await createImageBitmap(blob);try{const sample=document.createElement('canvas');sample.width=64;sample.height=64;const c=sample.getContext('2d',{willReadFrequently:true});if(!c)throw Error('Canvas measurement unavailable');c.drawImage(image,0,0,64,64);return creamPhotoTreatmentFromPixels(c.getImageData(0,0,64,64).data)}finally{image.close()}
}
/** Source-space crop, retaining the asset's recorded subject instead of its empty text area. */
export function creamPhotoCrop(width:number,height:number,targetWidth:number,targetHeight:number,focus={x:.5,y:.5}){
 if([width,height,targetWidth,targetHeight].some(n=>!Number.isFinite(n)||n<=0)||[focus.x,focus.y].some(n=>!Number.isFinite(n)||n<0||n>1))throw Error('Invalid photographic crop');
 const scale=Math.max(targetWidth/width,targetHeight/height),cropWidth=targetWidth/scale,cropHeight=targetHeight/scale;
 return {x:Math.max(0,Math.min(width-cropWidth,focus.x*width-cropWidth/2)),y:Math.max(0,Math.min(height-cropHeight,focus.y*height-cropHeight/2)),width:cropWidth,height:cropHeight};
}
/** Keep the original wording. Use authored hierarchy when present, otherwise split only on paragraph boundaries. */
export function creamEditorialCopy(slide:EditorialSlide){
 if(slide.headline!==undefined)return {kicker:slide.kicker??'',headline:slide.headline,body:[slide.highlight,slide.body].filter(Boolean).join('\n\n')};
 const parts=slide.text.trim().split(/\n\s*\n/u);
 return {kicker:slide.kicker??'',headline:parts[0],body:parts.slice(1).join('\n\n')};
}
export function creamEditorialRubric(topic:string){return /музык|композитор|звук|тишин|тон[а-яё]/iu.test(topic)?'КИНО И МУЗЫКА':/акт[её]р|игр[аеы]|роль/iu.test(topic)?'АКТЁРСКОЕ МАСТЕРСТВО':'КИНО'}
export function creamUsesDarkPanel(slide:EditorialSlide,index:number,bodyLines:number){return slide.creamPanel!=='light'&&bodyLines>0&&(index===0||(index===1&&bodyLines>=3))}
export async function renderCreamEditorial(slide:EditorialSlide,index:number,blob:Blob,rubric=''):Promise<Blob>{
 const copy=creamEditorialCopy(slide);if(!copy.kicker)copy.kicker=rubric;
 const fonts=await Promise.all([document.fonts.load('400 106px "Persona Editorial Literata"',copy.headline),document.fonts.load('400 48px "Persona Editorial Golos"',copy.kicker+' '+copy.body+' Искусство')]);
 if(fonts.some(f=>!f.length))throw Error('Не загружены шрифты Cream Editorial');
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
 const c=canvas.getContext('2d');if(!c)throw Error('Canvas недоступен');
 // Fixed paper grain; source/reference image bytes are never modified.
 const paper=c.createImageData(1080,1350);let seed=431;
 for(let i=0;i<paper.data.length;i+=4){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const grain=(seed%9)-4;paper.data[i]=239+grain;paper.data[i+1]=229+grain;paper.data[i+2]=210+grain;paper.data[i+3]=255}
 c.putImageData(paper,0,0);
 const ink='#292119';c.textBaseline='top';
 const measure=(value:string,width:number,max:number,min:number,family:string,weight:number,leading:number,maxLines:number)=>{
  if(!value.trim())return {lines:[] as string[],size:max,step:Math.ceil(max*leading),family,weight};
  for(let size=max;size>=min;size-=2){c.font=weight+' '+size+'px "'+family+'"';let lines:string[];try{lines=wrapEditorialText(value,width,s=>c.measureText(s).width,true)}catch{continue}if(lines.length<=maxLines)return {lines,size,step:Math.ceil(size*leading),family,weight}}
  throw Error('Текст не помещается в Cream Editorial: сократите формулировку, не обрезая смысл.');
 };
 const headline=measure(copy.headline,928,index===0?106:100,80,'Persona Editorial Literata',400,1.08,4);
 const body=measure(copy.body,928,48,42,'Persona Editorial Golos',400,1.28,5);
 const titleY=copy.kicker?(index===0?146:134):80;
 const imageY=Math.max(340,titleY+headline.lines.length*headline.step+44);
 const panel=creamUsesDarkPanel(slide,index,body.lines.length);
 const footer=body.lines.length?body.lines.length*body.step+(panel?114:150):80;
 const imageEnd=Math.min(1350-footer,imageY+740),imageH=imageEnd-imageY;
 if(imageH<360)throw Error('Недостаточно места для содержательного изображения Cream Editorial');
 const draw=(layout:ReturnType<typeof measure>,x:number,y:number)=>{c.font=layout.weight+' '+layout.size+'px "'+layout.family+'"';for(const [i,line] of layout.lines.entries())c.fillText(line,x,y+i*layout.step)};
 c.fillStyle=ink;
 if(copy.kicker){c.font='400 31px "Persona Editorial Golos"';let x=76;for(const ch of copy.kicker.toUpperCase()){if(x+c.measureText(ch).width>1004)throw Error('Рубрика не помещается');c.fillText(ch,x,62);x+=c.measureText(ch).width+2}}
 draw(headline,76,titleY);
 // Approved examples use inset photographic windows, not full-bleed bands.
 const imageX=index===0?40:64,imageW=1080-imageX*2,image=await createImageBitmap(blob);
 const treatment=slide.background?.photoTreatment==='cream-muted-v1'?await measureCreamPhotoTreatment(blob):undefined;
 c.save();if(treatment)c.filter=treatment.filter;
 try{if(slide.background?.fit==='contain'){
  // Publicity posters retain their whole composition and credits inside the same paper window.
  const scale=Math.min(imageW/image.width,imageH/image.height),width=image.width*scale,height=image.height*scale;
  c.drawImage(image,imageX+(imageW-width)/2,imageY+(imageH-height)/2,width,height);
 }else{const crop=creamPhotoCrop(image.width,image.height,imageW,imageH,slide.background?.focalPoint);c.drawImage(image,crop.x,crop.y,crop.width,crop.height,imageX,imageY,imageW,imageH)}}finally{c.restore();image.close()}
 if(body.lines.length){
  if(panel){c.fillStyle='#29231D';c.fillRect(0,imageEnd,1080,1350-imageEnd);c.fillStyle='#F2E9DC';draw(body,76,imageEnd+50)}
  else{c.fillStyle=ink;c.globalAlpha=.5;c.fillRect(76,imageEnd+40,144,1.5);c.globalAlpha=1;draw(body,76,imageEnd+76)}
 }
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG не создан')),'image/png'));
}
