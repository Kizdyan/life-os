import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filmImageQueries,officialFilmCandidates,validateFilmImageSelection} from './persona-carousel-backgrounds.mjs';
import {discoverCarouselImages} from './persona-carousel-research.mjs';
test('live controller rejects irrelevant pictures, repeats a work-scoped search once and never uses bare old queries',async()=>{
 const report={draft:{slides:Array.from({length:5},(_,i)=>({headline:'Scene '+i,body:'Gabriel in the film.'}))}},context={input:{selectedTopic:{workTitle:'Good Fortune'}},visualAssets:[],sources:[]};let searches=0,reviews=0;
 const assets=await discoverCarouselImages(report,context,[0,1,2,3,4],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/cache'},search:async(title,opts)=>{assert.equal(title,'Good Fortune');assert.ok(opts.queries.every(q=>q.query.includes('"Good Fortune"')));searches++;return {assets:Array.from({length:5},(_,i)=>({id:searches+'-'+i,filmTitle:title,title:'Official scene'})),images:['/9j/AA==']}},generate:async(p,m,opts)=>{reviews++;assert.ok(opts.sourceImages);return {draft:{selections:Object.fromEntries([0,1,2,3,4].map(i=>[i,{candidate:i,relevant:reviews>1,confidence:reviews>1?'clear':'uncertain',reason:'Visible scene relevance'}]))}}}});
 assert.equal(searches,2);assert.equal(reviews,2);assert.equal(assets.length,5);assert.ok(context.imageAssets.every(a=>a.id.startsWith('2-')));
});
test('every film query retains work and slide context; no article-word fallback',()=>{
 const q=filmImageQueries({draft:{slides:[{headline:'Ангел Габриэль',body:'Keanu Reeves и музыкальное решение.'}]}},{input:{selectedTopic:{originalWorkTitle:'Good Fortune'}}},[0]);
 assert.match(q[0].query,/"Good Fortune"/);assert.match(q[0].query,/Габриэль/);assert.match(q[0].query,/Keanu Reeves/);assert.throws(()=>filmImageQueries({draft:{slides:[]}},{},[0]),/WORK_CONTEXT/);
});
test('official discovery binds exact film and excludes logos or another film',()=>{
 const page={url:'https://www.lionsgatepublicity.com/theatrical/good-fortune',text:'Back\nGOOD FORTUNE\nFilm Stills',images:[{src:'https://www.lionsgatepublicity.com/logo.png'},{src:'https://lionsgate.brightspotcdn.com/a/still.jpg',caption:'Keanu Reeves as Gabriel. Photo Credit: Eddy Chen',width:1600,height:1000}]};
 assert.equal(officialFilmCandidates(page,'Good Fortune').length,1);assert.throws(()=>officialFilmCandidates(page,'Jaws'),/WORK_IDENTITY/);
 assert.throws(()=>officialFilmCandidates({...page,url:'https://attacker.invalid/'},'Good Fortune'),/source/);
});
test('a license or familiar word is not semantic approval; unclear, duplicate and foreign selections reject',()=>{
 const assets=Array.from({length:5},(_,i)=>({id:'asset-'+i,filmTitle:'Good Fortune',provider:'official-film-publicity'}));
 const value={draft:{selections:Object.fromEntries(assets.map((a,i)=>[i,{candidate:i,relevant:true,confidence:'clear',reason:'Official character supports this slide.'}]))}};
 assert.equal(validateFilmImageSelection(value,assets,[0,1,2,3,4],'Good Fortune').length,5);
 const bad=structuredClone(value);bad.draft.selections[0].relevant=false;assert.throws(()=>validateFilmImageSelection(bad,assets,[0,1,2,3,4],'Good Fortune'),/RELEVANCE/);
 bad.draft.selections[0]={...value.draft.selections[0],candidate:1};assert.throws(()=>validateFilmImageSelection(bad,assets,[0,1,2,3,4],'Good Fortune'),/RELEVANCE/);
 assets[0].filmTitle='Other film';assert.throws(()=>validateFilmImageSelection(value,assets,[0,1,2,3,4],'Good Fortune'),/RELEVANCE/);
});

test('image relevance checkpoint resumes without inference and rejects changed feedback or source bytes',async()=>{
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path'),{createHash}=await import('node:crypto');const dir=await mkdtemp(join(tmpdir(),'film-resume-')),hash=v=>createHash('sha256').update(v).digest('hex');
 const bytes=Buffer.alloc(1100);bytes.set([255,216,255]);bytes.set([255,217],1098);const sha=hash(bytes),report={draft:{slides:[{headline:'Gabriel',body:'Good Fortune'}]}},context=()=>({input:{selectedTopic:{workTitle:'Good Fortune'}},visualAssets:[]});
 const asset={id:'official-'+sha,sha256:sha,provider:'official-film-publicity',generated:false,filmTitle:'Good Fortune',title:'Gabriel',license:'Copyrighted publicity material',fetchedAt:'2026-12-02T10:00:00Z',sourceUrl:'https://www.lionsgatepublicity.com/theatrical/good-fortune',downloadUrl:'https://lionsgate.brightspotcdn.com/a/still.jpg',sourcePageSha256:'b'.repeat(64),rightsStatus:'PUBLICATION_PERMISSION_UNCONFIRMED',usageCheck:{scope:'private-author-review-only'},width:1600,height:1000,mime:'image/jpeg',slideIndex:0,relevanceEvidence:{reason:'Visible character',modelReview:true,authorApproved:false}};
 try{await writeFile(join(dir,sha+'.jpg'),bytes);const assets=[asset];await writeFile(join(dir,'image-discovery.json'),JSON.stringify({version:2,policy:'named-work-real-image-review-v2',model:'local',workTitle:'Good Fortune',draftSha256:hash(JSON.stringify(report.draft)),feedbackSha256:hash('critic'),indices:[0],assets,selectionSha256:hash(JSON.stringify(assets))}));
 const opts={model:'local',profile:{},editorialFeedback:'critic',env:{PERSONA_FILM_IMAGE_REVIEW_CHECKPOINT_DIR:dir,PERSONA_EDITORIAL_IMAGE_CACHE_DIR:dir},generate:async()=>{throw Error('Repeated inference')},search:async()=>{throw Error('Repeated download')}};
 assert.equal((await discoverCarouselImages(report,context(),[0],opts))[0].id,asset.id);await assert.rejects(discoverCarouselImages(report,context(),[0],{...opts,editorialFeedback:'changed'}),/checkpoint/);await writeFile(join(dir,sha+'.jpg'),Buffer.alloc(1100));await assert.rejects(discoverCarouselImages(report,context(),[0],opts),/hash mismatch/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
