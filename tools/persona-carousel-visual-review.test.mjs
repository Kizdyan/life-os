import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {registerApprovedCreamReferences,retrieveApprovedCreamReferences} from './persona-reference-intelligence.mjs';
import {FOLDERS} from './persona-yandex-library.mjs';
import {normalizeVisualReviewRequest,validateVisualOpinion,reviewCarouselVisual,reviewCarouselVisualCached,imageOnlyCorrectionIndices,assertImageOnlyCorrection} from './persona-carousel-visual-review.mjs';
// Actual structurally valid 1080x1350 grayscale PNG with deterministic pixels.
function chunk(type,data){
 const name=Buffer.from(type),content=Buffer.concat([name,data]);
 let crc=0xffffffff;for(const b of content){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
 const size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(data.length);sum.writeUInt32BE((crc^0xffffffff)>>>0);
 return Buffer.concat([size,content,sum]);
}
const header=Buffer.alloc(13);header.writeUInt32BE(1080);header.writeUInt32BE(1350,4);header[8]=8;
const pixels=Buffer.alloc(1081*1350);for(let y=0;y<1350;y++)for(let x=1;x<=1080;x++)pixels[y*1081+x]=(x*7+y*13)%256;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
const request={topic:'Кино',text:'Заголовок',index:1,total:7,png:png.toString('base64'),sha256:createHash('sha256').update(png).digest('hex')};
const opinion={scores:{readability:4,hierarchy:4,composition:3,brandCoherence:4,imageRelevance:3},issues:[],summary:'Нужен авторский просмотр'};
test('Cream critic refuses text-only style substitution without the original reference bank',async()=>{let calls=0;await assert.rejects(reviewCarouselVisual({request:{...request,styleContract:'cream-editorial-v1'},model:'vision',fetchImpl:async()=>{calls++;throw Error('must not infer')}}),/CREAM_REFERENCE_BANK_MISSING/);assert.equal(calls,0)});
test('approved bank preserves exact originals, supplies actual role-matched image bytes and rejects changes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'cream-bank-')),originals=join(root,'originals'),cache=join(root,'cache');await mkdir(originals);
 const config=JSON.parse(await readFile(new URL('../config/persona-cream-reference-bank.json',import.meta.url),'utf8'));
 try{
  // Synthetic integrity fixtures only, never evidence of approved artwork.
  for(const [i,r] of config.references.entries())await writeFile(join(originals,r.id+'.png'),Buffer.concat([png,Buffer.from([i])]));
  const before=await readFile(join(originals,config.references[0].id+'.png'));
  assert.equal((await registerApprovedCreamReferences({cache,originals})).count,10);
  assert.equal((await registerApprovedCreamReferences({cache,originals})).reused,true);
  const refs=await retrieveApprovedCreamReferences({cache,index:1,total:5});assert.equal(refs[0].referenceId,'B135452A');assert.equal(refs[1].referenceId,'CAC18E12');assert.deepEqual(Buffer.from(refs[0].image,'base64'),before);
  const result=await reviewCarouselVisual({request:{...request,styleContract:'cream-editorial-v1'},model:'vision',referenceCache:cache,fetchImpl:async(url,init)=>{if(url.endsWith('/show'))return {ok:true,json:async()=>({capabilities:['vision']})};const body=JSON.parse(init.body);assert.equal(body.messages[1].images.length,3);assert.ok(body.messages[1].images.includes(refs[0].image));assert.match(body.messages[0].content,/Cream Editorial/);assert.match(body.messages[0].content,/нижняя шоколадная плашка.*допустима/iu);return {ok:true,json:async()=>({message:{content:JSON.stringify(opinion)}})}}});
  assert.equal(result.referenceEvidence[0].preference,'author-approved-style-reference');assert.equal(result.approved,false);
  let calls=0;const cacheFile=join(root,'opinion.json'),options={request:{...request,styleContract:'cream-editorial-v1'},model:'vision',referenceCache:cache,cacheFile,review:async()=>{calls++;return result}};
  await reviewCarouselVisualCached(options);await reviewCarouselVisualCached(options);assert.equal(calls,1,'same PNG and unchanged references reuse the saved review');await reviewCarouselVisualCached({...options,cacheFile:join(root,'reused.json'),reuseFrom:cacheFile});assert.equal(calls,1,'unchanged slide reuses its previous revision opinion');
  const cached=JSON.parse(await readFile(cacheFile,'utf8'));cached.summary='Changed saved opinion';await writeFile(cacheFile,JSON.stringify(cached));await assert.rejects(reviewCarouselVisualCached(options),/changed or mismatched/);assert.equal(calls,1,'conflicting receipt is preserved, not inferred again');
  const path=join(cache,'catalogs',FOLDERS[1],'approved-cream-originals',refs[0].assetSha256+'.png');await writeFile(path,Buffer.concat([png,Buffer.from([99])]));
  await assert.rejects(retrieveApprovedCreamReferences({cache,index:1,total:5}),/bytes changed/);assert.deepEqual(await readFile(join(originals,config.references[0].id+'.png')),before);
 }finally{await rm(root,{recursive:true,force:true})}
});
test('exact PNG and digest checked before review',()=>{
 assert.equal(normalizeVisualReviewRequest(request).sha256,request.sha256);
 for(const patch of [{sha256:'0'.repeat(64)},{index:8},{png:'AAAA'},{total:2}])assert.throws(()=>normalizeVisualReviewRequest({...request,...patch}));
});
test('actual image bytes reach only local vision endpoint; no approval claim',async()=>{
 const calls=[];
 const result=await reviewCarouselVisual({request,model:'qwen3-vl:2b-instruct',fetchImpl:async(url,init)=>{
  calls.push(url);const body=JSON.parse(init.body);
  if(url.endsWith('/show'))return {ok:true,json:async()=>({capabilities:['vision']})};
  assert.equal(body.messages[1].images[0],request.png);
  return {ok:true,json:async()=>({message:{content:JSON.stringify(opinion)}})};
 }});
 assert.deepEqual(calls,['http://127.0.0.1:11434/api/show','http://127.0.0.1:11434/api/chat']);
 assert.equal(result.sha256,request.sha256);assert.equal(result.approved,false);assert.equal(result.published,false);
 assert.equal(result.status,'AUTHOR_REVIEW_REQUIRED');
});
test('explicit 11435 profile preserves model context and never discovers on 11434',async()=>{
 const calls=[];const localInference={endpoint:'http://127.0.0.1:11435',contextLength:65536,timeoutMs:1800000,keepAlive:'30m'};
 const result=await reviewCarouselVisual({request,model:'qwen3.6:27b-q4_K_M',localInference,fetchImpl:async(url,init)=>{calls.push(url);if(url.endsWith('/show'))return {ok:true,json:async()=>({capabilities:['vision']})};const body=JSON.parse(init.body);assert.equal(body.options.num_ctx,65536);assert.equal(body.keep_alive,'30m');return {ok:true,json:async()=>({message:{content:JSON.stringify(opinion)}})}}});
 assert.ok(calls.every(u=>u.startsWith(localInference.endpoint)));assert.equal(result.approved,false);
 await assert.rejects(reviewCarouselVisual({request,model:'vision',localInference:{...localInference,endpoint:'https://remote.test'}}),/loopback/);
});
test('cancelled review never starts inference',async()=>{const controller=new AbortController();controller.abort();let calls=0;await assert.rejects(reviewCarouselVisual({request,model:'vision',signal:controller.signal,fetchImpl:async()=>{calls++;throw Error('must not run')}}));assert.equal(calls,0)});
test('low scores produce revision advice; nonvision model and invalid response fail closed',async()=>{
 assert.throws(()=>validateVisualOpinion({...opinion,scores:{...opinion.scores,readability:6}}));
 const fetchImpl=async(url)=>({ok:true,json:async()=>url.endsWith('/show')?{capabilities:['vision']}:{message:{content:JSON.stringify({...opinion,scores:{...opinion.scores,readability:2}})}}});
 assert.equal((await reviewCarouselVisual({request,model:'vision',fetchImpl})).status,'REVISION_SUGGESTED');
 await assert.rejects(reviewCarouselVisual({request,model:'text-only',fetchImpl:async()=>({ok:true,json:async()=>({capabilities:['completion']})})}),/does not advertise vision/);
});


test('critic requests bounded opinion strings and preserves invalid raw replies before validation',async()=>{
 let raw;const bad={...opinion,summary:'x'.repeat(401)};
 await assert.rejects(reviewCarouselVisual({request,model:'vision',onRawResponse:async value=>{raw=value},fetchImpl:async(url,init)=>{if(url.endsWith('/show'))return {ok:true,json:async()=>({capabilities:['vision']})};const schema=JSON.parse(init.body).format;assert.equal(schema.properties.summary.maxLength,400);assert.equal(schema.properties.issues.items.properties.observation.maxLength,240);assert.equal(schema.properties.issues.items.properties.change.maxLength,240);return {ok:true,json:async()=>({message:{content:JSON.stringify(bad)}})}}}),/invalid_visual_opinion/);assert.equal(JSON.parse(raw.message.content).summary.length,401);
});


test('one malformed critic reply is repaired once with raw evidence retained',async()=>{
 let calls=0,raw=0;const result=await reviewCarouselVisual({request,model:'vision',onRawResponse:async()=>{raw++},fetchImpl:async(url,init)=>{if(url.endsWith('/show'))return {ok:true,json:async()=>({capabilities:['vision']})};calls++;if(calls===2)assert.match(JSON.parse(init.body).messages[0].content,/предыдущий ответ/iu);return {ok:true,json:async()=>({message:{content:calls===1?'broken JSON':JSON.stringify(opinion)}})}}});assert.equal(calls,2);assert.equal(raw,2);assert.equal(result.approved,false);
});


test('image-only criticism freezes checked public copy while allowing asset selection',()=>{
 const opinions=[{...opinion,scores:{...opinion.scores,imageRelevance:2},issues:[{dimension:'imageRelevance',severity:'major',observation:'Wrong instrument',change:'Choose a relevant illustration'}]}],parent={draft:{title:'Original',caption:'Checked caption',slides:[{headline:'Original heading',body:'Checked fact',assetId:'one',sourceUrls:['https://source.test']}]}};assert.deepEqual(imageOnlyCorrectionIndices(opinions),[0]);const corrected=structuredClone(parent);corrected.draft.slides[0].assetId='two';assert.doesNotThrow(()=>assertImageOnlyCorrection(corrected,parent,opinions));corrected.draft.caption='Unrequested rewrite';assert.throws(()=>assertImageOnlyCorrection(corrected,parent,opinions),/PUBLIC_COPY_CHANGED_OUTSIDE_VISUAL_SCOPE/);assert.equal(imageOnlyCorrectionIndices([{...opinions[0],scores:{...opinions[0].scores,readability:2}}]),null,'mixed substantive criticism must retain the broader editorial route');
});
