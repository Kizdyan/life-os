import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp, writeFile, rm, mkdir, readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {designStudy} from './persona-design-study.mjs';
import {summarizeMaterials} from './persona-local-batch.mjs';
import {finishAutonomousCarouselExport} from './persona-local-executor.mjs';
import {reviewLocalCarouselSources} from './persona-carousel-research.mjs';
import {planVisualCorrections,evaluateVisualCorrections} from './persona-carousel-visual-review.mjs';

const scores={readability:5,hierarchy:4,composition:4,brandCoherence:4,imageRelevance:4};
const issue={dimension:'readability',severity:'major',observation:'Слипшиеся буквы',change:'Верни трекинг'};
const opinion={scores,issues:[issue]};
test('a different headline cannot fix tracking, or hide a new regression',()=>{
 const plan=planVisualCorrections([opinion]);
 assert.equal(plan.issues[0].action,'typography');
 const before={slides:[{headline:'До'}]}, after={slides:[{headline:'После'}]};
 const clean={scores,issues:[]};
 assert.equal(evaluateVisualCorrections(plan,before,after,[clean]).status,'NEEDS_REVISION');
 after.slides[0].typography={tracking:1};
 assert.equal(evaluateVisualCorrections(plan,before,after,[{scores:{...scores,readability:3},issues:[]}]).status,'NEEDS_REVISION');
 assert.equal(evaluateVisualCorrections(plan,before,after,[clean]).status,'AWAITING_AUTHOR');
 assert.equal(evaluateVisualCorrections(plan,before,after,[{...clean,issues:[{...issue,dimension:'composition'}]}]).status,'NEEDS_REVISION');
});
test('same PNG cannot prove a different layout',()=>{
 const p=planVisualCorrections([{...opinion,sha256:'aa',issues:[{...issue,dimension:'composition',observation:'Пустая плашка',change:'Удалить'}]}]);
 assert.equal(p.issues[0].action,'layout');
 const result=evaluateVisualCorrections(p,{slides:[{}]},{slides:[{layout:'new'}]},[{sha256:'aa',scores,issues:[]}]);
 assert.equal(result.status,'NEEDS_REVISION');
});
test('failed or unexported work never labelled ready',()=>{
 const a={status:'PASS',materialStatus:'AUTHOR_REVIEW_REQUIRED',hasExport:true};
 assert.equal(summarizeMaterials([a]),'AWAITING_AUTHOR');
 assert.equal(summarizeMaterials([a,{status:'BLOCKED'}]),'BLOCKED');
 assert.equal(summarizeMaterials([{...a,hasExport:false}]),'UNCONFIRMED');
 assert.equal(summarizeMaterials([{...a,materialStatus:'NEEDS_REVISION'}]),'NEEDS_REVISION');
});
test('legacy route preserves evidence instead of paying to rewrite a tracking defect',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'type-route-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const dir=join(directory,'export'); await mkdir(dir);
 const save=(path,v)=>writeFile(path,JSON.stringify(v));
 await save(join(directory,'draft.json'),{value:{draft:{slides:Array(5).fill({})}}});
 await save(join(dir,'visual-review-summary.json'),{status:'NEEDS_REVISION',slidesReviewed:5,approved:false,published:false});
 for(let i=1;i<=5;i++)await save(join(dir,'visual-review-'+i+'.json'),opinion);
 const r=await finishAutonomousCarouselExport({directory,resumeReview:true,produce:()=>assert.fail('wrong route')});
 assert.equal(r.designRevision.reason,'DESIGN_EDITOR_REQUIRED');
 assert.equal(r.materialStatus,'NEEDS_REVISION');
 assert.equal(JSON.parse(await readFile(r.designRevision.feedbackFile)).plan.issues.length,5);
});
test('headline-only repair keeps long caption and source checks',async()=>{
 const url='https://theasc.com/articles/source';
 const caption=Array(4).fill('Картер. '+'Музыка помогает прочитать сцену. '.repeat(11)).join('\n\n');
 const report={summary:'Draft',findings:[],nextActions:[],draft:{title:'История',angle:'Ремесло',caption,musicProposal:'Права неизвестны.',slides:[1,2,3,4,5].map(i=>({headline:'Факт '+i,body:'Пояснение.',sourceUrls:[url],assetId:'asset-'+i}))}};
 const context={input:{captionArticleRequired:true},sources:[{url,content:'Carter'}],visualAssets:report.draft.slides.map(s=>({id:s.assetId}))};
 const opts={correctionPaths:['slides.0.headline'],generate:async(p,m,o)=>{
  assert.ok(!o.responseSchema.properties.draft.required.includes('caption'));
  assert.ok(o.responseSchema.properties.draft.required.includes('entities'));
  return {draft:{status:'REVISION_PROPOSED',patches:[{path:'slides.0.headline',original:'Факт 1',value:'Факт о музыке',sourceParagraph:0,reason:'Уточнение'}],entities:[{canonical:'Картер',sourceName:'Carter',sourceParagraph:0,variants:[]}]}};
 }};
 const r=await reviewLocalCarouselSources(report,context,opts);
 assert.equal(r.report.draft.caption,caption);
 assert.equal(r.report.draft.slides[0].headline,'Факт о музыке');
 await assert.rejects(reviewLocalCarouselSources(report,context,{...opts,generate:async()=>({draft:{patches:[],caption:'replace'}})}),/protected caption/);
});
test('private study sends separate images and retains timings, never approves an unrendered proposal',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'art-study-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const images=[];
 for(const role of ['photo','reference','rejected']){
  const path=join(directory,role), bytes=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),Buffer.alloc(100),Buffer.from(role)]);
  await writeFile(path,bytes);images.push({role,path,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 const job={mode:'private-study',study:'type',headline:'Текст',font:'Проверка',roles:{text:'#aabbee',accent:'#aa2200',dominant:'#110033'},model:'fixture',localInference:{endpoint:'http://localhost:11435'},images};
 let calls=0;
 const proposal={layout:'full-photo',photo:[0,0,1000,1000],title:[10,30,500,500],align:'left',titleSize:90,removeDecoration:true,accentWord:'',subjectDetail:'fixture',rationale:'fixture',referenceObservation:'fixture',checkOnPhone:'fixture'};
 const transport=async(url,init)=>{
   if(url.endsWith('/show'))return {ok:true,json:async()=>({capabilities:['vision']})};
   const body=JSON.parse(init.body);calls++;
   assert.equal(body.messages[1].images.length,3);
   assert.deepEqual(JSON.parse(body.messages[1].content).evidence.map(x=>x.role),images.map(x=>x.role));
   return {ok:true,json:async()=>({done:true,done_reason:'stop',eval_duration:25000000,message:{content:JSON.stringify(proposal)}})};
 };
 const r=await designStudy(job,transport);
 assert.equal(r.times.eval_durationMs,25);assert.equal(r.approved,false);assert.equal(r.status,'RENDER_REQUIRED');
 proposal.title=[600,0,800,400];
 assert.equal((await designStudy(job,transport)).status,'NEEDS_REVISION');
 images[1].sha256='changed';
 await assert.rejects(designStudy(job,transport),/changed image/);
 assert.equal(calls,2);
});
