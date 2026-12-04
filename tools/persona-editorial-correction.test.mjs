import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planVisualCorrections,evaluateVisualCorrections,verifyCreativeMemoryApplication} from './persona-carousel-visual-review.mjs';
import {CAPTION_MAX,validateArticleConsistency} from './persona-reference-intelligence.mjs';
import {loadProductionCreativeMemory,generateAutonomousLocalCarousel,reviewLocalCarouselSources} from './persona-carousel-research.mjs';
import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
const opinion={scores:{readability:4,hierarchy:4,composition:2,brandCoherence:2,imageRelevance:2},issues:[
 {dimension:'composition',severity:'major',observation:'Постер слишком мал',change:'Увеличить изображение'},
 {dimension:'brandCoherence',severity:'major',observation:'Слишком насыщенный цвет',change:'Снизить насыщенность'},
 {dimension:'imageRelevance',severity:'major',observation:'Не тот предмет',change:'Заменить изображение'}]};
test('mixed visual defects retain individual actionable identities',()=>{
 const p=planVisualCorrections([opinion]);assert.equal(p.issues.length,3);
 assert.deepEqual(p.issues.map(x=>x.action),['crop','color-grade','image-search']);
 assert.equal(new Set(p.issues.map(x=>x.id)).size,3);
});
test('unrelated copy edits cannot close any visual defect',()=>{
 const plan=planVisualCorrections([opinion]),before={slides:[{headline:'До',assetId:'a'}]},after={slides:[{headline:'После',assetId:'a'}]};
 const r=evaluateVisualCorrections(plan,before,after,[opinion]);assert.equal(r.status,'NEEDS_REVISION');assert.ok(r.issues.every(i=>i.status==='UNRESOLVED'));
});
test('changed asset without post-render acceptance remains unresolved',()=>{
 const plan=planVisualCorrections([opinion]);const r=evaluateVisualCorrections(plan,{slides:[{assetId:'a'}]},{slides:[{assetId:'b'}]},[opinion]);assert.equal(r.status,'NEEDS_REVISION');
});
test('only corresponding applied actions AND a fresh clean visual opinion close defects',()=>{
 const p=planVisualCorrections([opinion]);
 const r=evaluateVisualCorrections(p,{slides:[{assetId:'a'}]},{slides:[{assetId:'b',renderAdjustments:{fit:'cover',photoTreatment:'cream-muted-v1'}}]},[{scores:{readability:5,hierarchy:5,composition:5,brandCoherence:5,imageRelevance:5},issues:[]}]);
 assert.equal(r.status,'AWAITING_AUTHOR');assert.ok(r.issues.every(i=>i.status==='RESOLVED'));assert.equal(r.approved,false);
});
test('production memory reads existing author rules with source hashes, excluding local-only comments',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-author-memory-'));
 try{const file=join(dir,'feedback.json');await writeFile(file,JSON.stringify([{id:'author-rule',scope:'brand',comment:'Подпись — самостоятельная мини-статья.'},{id:'local-note',comment:'Only this slide'}]));
 const r=await loadProductionCreativeMemory({PERSONA_CREATIVE_FEEDBACK_FILE:file});assert.deepEqual(r.entries.map(e=>e.id),['author-rule']);assert.match(r.sha256,/^[a-f0-9]{64}$/);assert.match(r.sources[0].sha256,/^[a-f0-9]{64}$/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('caption contract is shared and catches inconsistent source-bound entity names',()=>{
 assert.equal(CAPTION_MAX,4500);
 const r=validateArticleConsistency({caption:'Трэйси Кук.\n\nТрисси Кук.',slides:[]},{entities:[{canonical:'Трисси Кук',variants:['Трэйси Кук'],sourceName:'Tricia Cooke',sourceParagraph:0}]},[{content:'Tricia Cooke'}]);
 assert.ok(r.problems.includes('ENTITY_NAME_CONFLICT'));
 assert.ok(r.problems.includes('CAPTION_ARTICLE_INCOMPLETE'));
});
test('a hash-bound legacy short caption can enter repair, without replaying writer and within provider budget',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-caption-migration-'));
 try{
  const url='https://theasc.com/articles/fixture',date='2026-12-03',source={url,content:'Actual source evidence. The composer explains Film.'};
  const value={draft:{title:'Тема',angle:'Ремесло',caption:'Краткая подпись.',musicProposal:'Права неизвестны.',publicationDate:date,slides:[1,2,3,4,5].map(i=>({headline:'Film: наблюдение '+i,body:'Композитор объясняет деталь.',assetId:'asset-'+i,sourceUrls:[url]})),grounding:[1,2,3,4,5].map(index=>({index,sourceUrl:url,quote:'Actual source evidence.'}))},readiness:{content:'AUTHOR_REVIEW_REQUIRED',problems:[]}};
  const raw=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value,approved:false,published:false}),sha=createHash('sha256').update(raw).digest('hex');
  await writeFile(join(dir,'draft.json'),raw);await writeFile(join(dir,'producer-receipt.json'),JSON.stringify({kind:'LOCAL_UNCONFIRMED_DRAFT',status:'PASS',stdout:JSON.stringify(value),artifacts:[{path:'draft.json',sha256:sha}]}));
  await writeFile(join(dir,'autonomous-context.json'),JSON.stringify({input:{autonomous:true,publicationDate:date,selectedTopic:{workTitle:'Film'}},sources:[source],visualAssets:[1,2,3,4,5].map(i=>({id:'asset-'+i}))}));
  await writeFile(join(dir,'memory.json'),JSON.stringify([{id:'article',scope:'brand',comment:'Подпись — самостоятельная мини-статья.'}]));
  await writeFile(join(dir,'feedback.json'),JSON.stringify({producerSha256:sha,publicationDate:date,scope:'production-correction',plan:{issues:[]},remarks:['Расширить подпись по проверенному источнику.']}));
  await assert.rejects(generateAutonomousLocalCarousel({publicationDate:date,env:{PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:dir,PERSONA_EDITORIAL_FEEDBACK_FILE:join(dir,'feedback.json'),PERSONA_CREATIVE_FEEDBACK_FILE:join(dir,'memory.json'),PERSONA_CAROUSEL_VISION_MODEL:'local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435'},generate:async()=>{throw Error('Writer must not replay')},sourceReviewer:async(r,c,o)=>{assert.equal(c.input.captionArticleRequired,true);assert.ok(o.outputTokenBudget<=2400);throw Error('SOURCE_PHASE_REACHED')}}),/SOURCE_PHASE_REACHED/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('article correction requires an actual article field in the constrained response, not an optional patch',async()=>{
 await assert.rejects(reviewLocalCarouselSources({draft:{caption:'Old.',slides:[]}},{input:{captionArticleRequired:true},sources:[{content:'Tricia Cooke',url:'https://theasc.com/articles/fixture'}]},{model:'local',generate:async(p,m,o)=>{
  const d=o.responseSchema.properties.draft;assert.ok(d.required.includes('caption'));assert.equal(d.properties.caption.minLength,1200);assert.equal(d.properties.caption.maxLength,CAPTION_MAX);assert.deepEqual(d.properties.status.enum,['REVISION_PROPOSED']);assert.ok(!d.properties.patches.items.anyOf.some(c=>c.properties.path.const==='caption'));throw Error('ARTICLE_SCHEMA_VERIFIED');
 }}),/ARTICLE_SCHEMA_VERIFIED/);
});

test('missing memory or missing per-slide reviews cannot verify creative rules',()=>{
 assert.equal(verifyCreativeMemoryApplication(null,{slides:[{}]},null,null,[]).status,'MEMORY_MISSING');
 const memory={entries:[{id:'cream',body:'Cream Editorial',source:'author'},{id:'photo',body:'Релевантные фотографии',source:'author'}]};
 const result=verifyCreativeMemoryApplication(memory,{slides:[{}]},null,{compositionPreset:'cream-editorial-v1'},[]);
 assert.ok(result.records.every(r=>r.status==='NEEDS_REVISION'));
});
