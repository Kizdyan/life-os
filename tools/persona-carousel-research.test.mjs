import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,mkdir,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generatePersonaCarouselResearch,discoverLocalEditorialSources,generateAutonomousLocalCarousel,reviewLocalCarouselSources,loadLocalPublicationHistory,selectTopicVisualAssets} from './persona-carousel-research.mjs';
import {createPersonaMediaWorker} from './persona-media-worker.mjs';
const u1='https://www.filmexample.org/interview';
test('autonomous local route lets the model choose after actual discovery/history and never calls a paid provider',async()=>{
 const source={url:'https://theasc.com/articles/new-film',title:'Test Film interview',content:'Production evidence '.repeat(200),sha256:'a'.repeat(64)},seen=[],evidence=[];
 const topic={title:'Новая история',angle:'Профессиональная история',workTitle:'Тестовый фильм',originalWorkTitle:'Test Film',sourceUrls:[source.url]};
 const result=await generateAutonomousLocalCarousel({publicationDate:'2026-11-30',sourceReviewer:async(report,context)=>({report,review:{},changes:[],scope:'test-only'}),env:{PERSONA_CAROUSEL_VISION_MODEL:'test-local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435'},historyLoader:async()=>({entries:[{text:'Предыдущий пост'}],reserved:[],previousUrls:[],sourceSha256:'b'.repeat(64)}),discover:async()=>({sources:[source]}),onEvidence:async(n,v)=>evidence.push(n),generate:async(prompt,model,options)=>{const context=JSON.parse(prompt);seen.push(context);return options.target==='topics'?{draft:{topics:[topic]}}:{draft:{title:'Выбрано самой моделью'},readiness:{content:'AUTHOR_REVIEW_REQUIRED'}}}});
 assert.equal(seen.length,2);assert.equal(seen[0].input.history[0].text,'Предыдущий пост');assert.equal(seen[1].input.selectedTopic.title,topic.title);assert.equal(seen[1].sources[0].content,source.content);assert.ok(seen[1].visualAssets.some(a=>a.id==='library-piano-key'));assert.equal(result.autonomy.paidCalls,0);assert.equal(result.draft.publicationDate,'2026-11-30');assert.ok(evidence.includes('discovered-sources'));assert.ok(evidence.includes('source-editorial-review'));
});
test('free discovery reads actual allowed articles, records hashes and excludes previous source URLs',async()=>{
 const calls=[],fetchImpl=async url=>{calls.push(url);return new Response(url.endsWith('/articles')?'<a href="/articles/previous">Previous</a><a href = "/articles/new-film">New film</a>':'<title>Film interview</title><article><p>'+('Interview evidence from the actual page. '.repeat(30))+'</p></article>',{status:200})};
 const result=await discoverLocalEditorialSources({feeds:['https://theasc.com/articles'],previousUrls:['https://theasc.com/articles/previous'],fetchImpl});
 assert.equal(result.sources.length,1);assert.equal(result.sources[0].url,'https://theasc.com/articles/new-film');assert.match(result.sources[0].sha256,/^[a-f0-9]{64}$/);assert.ok(result.sources[0].content.includes('Interview evidence'));
 assert.ok(calls.every(u=>u.startsWith('https://theasc.com/')));
 let forbidden=0;await assert.rejects(discoverLocalEditorialSources({feeds:['http://127.0.0.1/private'],fetchImpl:async()=>{forbidden++}}),/source/i);assert.equal(forbidden,0);
});
const u2='https://www.filmexample.org/history';
const packet={
 title:'Зачем музыка предупреждает зрителя',
 angle:'Исследование реального кинопроизводства и воздействия музыки',
 caption:'Драматургия может начаться раньше появления героя.',
 slides:[
  {text:'Небанальный проверенный хук',sources:[{title:'Интервью',url:u1}],visualDirection:'Рояль в свете софита'},
  {text:'Что произошло на площадке',sources:[{title:'История',url:u2}]},
  {text:'Что сказал режиссёр',sources:[{title:'Интервью',url:u1}]},
  {text:'Как изменилось восприятие',sources:[{title:'История',url:u2}]},
  {text:'Авторский вывод о музыке',interpretation:true}
 ]
};
const result=(p=packet)=>({status:'completed',model:'openai/test',output:[
 {type:'web_search_call',results:[{url:u1,title:'Интервью'},{url:u2,title:'История'}]},
 {type:'message',content:[{type:'output_text',text:JSON.stringify(p)}]}
]});
test('explicit consent and local API key are required without any paid network request',async()=>{
 let calls=0;
 const mock=async()=>{calls++;throw Error('network should not be called')};
 await assert.rejects(generatePersonaCarouselResearch({theme:'Почему в кино страшно?',env:{},fetchImpl:mock}),/согласие/);
 await assert.rejects(generatePersonaCarouselResearch({theme:'Почему в кино страшно?',consent:true,env:{},fetchImpl:mock}),/PERPLEXITY_API_KEY|ключ/i);
 assert.equal(calls,0);
});
test('uses documented Agent API and refuses model-invented citations not in actual web results',async()=>{
 let request;
 const good=await generatePersonaCarouselResearch({
  theme:'История киномузыки',consent:true,env:{PERPLEXITY_API_KEY:'private-test-key'},
  fetchImpl:async(url,options)=>{
   request={url,body:JSON.parse(options.body),headers:options.headers};
   return {ok:true,json:async()=>result()};
  }
 });
 assert.equal(request.url,'https://api.perplexity.ai/v1/agent');
 assert.equal(request.body.tools[0].type,'web_search');
 assert.equal(request.body.max_steps,5);
 assert.equal('max_tool_calls' in request.body,false);
 assert.equal(request.body.store,false);
 assert.equal(request.headers.Authorization,'Bearer private-test-key');
 assert.doesNotMatch(JSON.stringify(request.body),/private-test-key/);
 assert.equal(good.status,'UNVERIFIED');assert.equal(good.approved,false);
 assert.equal(good.packet.slides.length,5);
 assert.equal(good.packet.slides[4].interpretation,true);
 const invented=structuredClone(packet);
 invented.slides[0].sources=[{title:'Выдумано',url:'https://invented.example/article'}];
 await assert.rejects(generatePersonaCarouselResearch({
  theme:'История киномузыки',consent:true,env:{PERPLEXITY_API_KEY:'private-test-key'},
  fetchImpl:async()=>({ok:true,json:async()=>result(invented)})
 }),/не найден в реальных результатах/);
});
test('research allows 8 sourced slides, never treating search citations as author approval',async()=>{
 const eight=structuredClone(packet);
 eight.slides.push(...[1,2,3].map(i=>({text:'Дополнительная проверяемая деталь '+i,sources:[{title:'Публикация',url:u1}]})));
 const response=await generatePersonaCarouselResearch({theme:'Музыкальная драматургия',consent:true,
  env:{PERPLEXITY_API_KEY:'test-only'},fetchImpl:async()=>({ok:true,json:async()=>result(eight)})});
 assert.equal(response.packet.slides.length,8);
 assert.equal(response.status,'UNVERIFIED');
 assert.equal(response.approved,false);
 await assert.rejects(generatePersonaCarouselResearch({theme:'Музыкальная драматургия',consent:true,
  env:{PERPLEXITY_API_KEY:'test-only'},fetchImpl:async()=>({ok:true,json:async()=>result({...eight,slides:[...eight.slides,eight.slides[0]]})})}),/5.?8/);
});
test('a message without web-search results is never accepted as researched',async()=>{
 await assert.rejects(generatePersonaCarouselResearch({
  theme:'История киномузыки',consent:true,env:{PERPLEXITY_API_KEY:'secret'},
  fetchImpl:async()=>({ok:true,json:async()=>({status:'completed',output:[
   {type:'message',content:[{type:'output_text',text:JSON.stringify(packet)}]}]})})
 }),/нет поисковых результатов/);
});
test('localhost Worker requires token and user consent for research and never marks it approved',async()=>{
 const root=await mkdtemp(join(tmpdir(),'persona-carousel-research-'));
 let researchCalls=0;
 const worker=createPersonaMediaWorker({
  port:0,outputRoot:root,ollamaModel:'unused',
  apiEnv:{PERPLEXITY_API_KEY:'testing-key'},
  carouselResearch:async()=>{researchCalls++;return {provider:'perplexity',status:'UNVERIFIED',packet}}
 });
 const base='http://127.0.0.1:'+await worker.start();
 const post=(body,token=worker.token)=>fetch(base+'/carousel-research',{
  method:'POST',headers:{'Content-Type':'application/json','X-Persona-Worker-Token':token},
  body:JSON.stringify(body)
 });
 try{
  const h=await(await fetch(base+'/health')).json();
  assert.equal(h.carouselResearch.configured,true);
  assert.equal((await post({theme:'История киномузыки',consent:true},'wrong')).status,401);
  assert.equal((await post({theme:'История киномузыки',consent:false})).status,400);
  assert.equal(researchCalls,0);
  const good=await post({theme:'История киномузыки',consent:true});
  assert.equal(good.status,200);
  assert.equal((await good.json()).status,'UNVERIFIED');
  assert.equal(researchCalls,1);
 }finally{await new Promise(r=>worker.server.close(r));await rm(root,{recursive:true,force:true})}
});

test('discovery selects its own topic and returns only an unverified candidate',async()=>{
 const discovered=structuredClone(packet);
 for(const slide of discovered.slides)slide.visualDirection='Конкретный кинематографичный кадр: '+slide.text;
 let calls=0;
 const env={PERPLEXITY_API_KEY:'test-only'};
 const fetchImpl=async(url,options)=>{
  calls++;
  const body=JSON.parse(options.body);
  assert.deepEqual(JSON.parse(body.input),{task:'Выбери тему самостоятельно',excludedTitles:['Уже использованная тема']});
  assert.match(body.instructions,/Самостоятельно выбери/);
  return {ok:true,json:async()=>result(discovered)};
 };
 const output=await generatePersonaCarouselResearch({mode:'discover',history:['Уже использованная тема'],consent:true,env,fetchImpl});
 assert.equal(calls,1);
 assert.equal(output.mode,'discover');
 assert.equal(output.status,'UNVERIFIED');
 assert.equal(output.approved,false);
 assert.equal(output.published,false);
 assert.equal(output.packet.title,discovered.title);
});
test('discovery rejects malformed inputs before spending, then rejects reused topics and inadequate results',async()=>{
 let calls=0;
 const env={PERPLEXITY_API_KEY:'test-only'};
 const valid=structuredClone(packet);
 for(const slide of valid.slides)slide.visualDirection='Крупный план: '+slide.text;
 const request={mode:'discover',consent:true,env};
 const mocked=p=>async()=>{calls++;return {ok:true,json:async()=>result(p)}};
 for(const bad of [{theme:'Готовая тема'},{history:'not-an-array'},{history:Array(21).fill('Повтор')},{mode:'unknown'},{history:['']}])
  await assert.rejects(generatePersonaCarouselResearch({...request,...bad,fetchImpl:mocked(valid)}));
 await assert.rejects(generatePersonaCarouselResearch({...request,consent:false,fetchImpl:mocked(valid)}),/согласие/);
 assert.equal(calls,0);
 await assert.rejects(generatePersonaCarouselResearch({...request,history:[' ЗАЧЕМ МУЗЫКА ПРЕДУПРЕЖДАЕТ ЗРИТЕЛЯ! '],fetchImpl:mocked(valid)}),/повторил/);
 await assert.rejects(generatePersonaCarouselResearch({...request,fetchImpl:mocked(packet)}),/визуальное решение/);
 const thin=structuredClone(valid);
 for(const slide of thin.slides.slice(2)){delete slide.sources;slide.interpretation=true}
 await assert.rejects(generatePersonaCarouselResearch({...request,fetchImpl:mocked(thin)}),/достаточно слайдов/);
 const repeated=structuredClone(valid);repeated.slides[1].text=repeated.slides[0].text;
 await assert.rejects(generatePersonaCarouselResearch({...request,fetchImpl:mocked(repeated)}),/повторяющиеся/);
});
test('worker discovery uses existing auth, consent and rate limit before invoking provider',async()=>{
 const root=await mkdtemp(join(tmpdir(),'persona-carousel-discover-'));
 let calls=0;
 const worker=createPersonaMediaWorker({
  port:0,outputRoot:root,ollamaModel:'unused',apiEnv:{PERPLEXITY_API_KEY:'test-only'},
  carouselResearch:async input=>{
   calls++;assert.equal(input.mode,'discover');assert.deepEqual(input.history,['Старая тема']);assert.equal(input.consent,true);
   assert.equal(input.theme,undefined);return {mode:'discover',provider:'perplexity',status:'UNVERIFIED',approved:false,packet};
  }
 });
 const base='http://127.0.0.1:'+await worker.start();
 const post=(body,token=worker.token)=>fetch(base+'/carousel-research',{method:'POST',headers:{'Content-Type':'application/json','X-Persona-Worker-Token':token},body:JSON.stringify(body)});
 try{
  const req={mode:'discover',history:['Старая тема'],consent:true};
  assert.equal((await post(req,'bad')).status,401);
  assert.equal((await post({...req,consent:false})).status,400);
  assert.equal((await post({...req,theme:'Не заданная моделью тема'})).status,400);
  assert.equal(calls,0);
  for(let i=0;i<5;i++){const response=await post(req);assert.equal(response.status,200);assert.equal((await response.json()).status,'UNVERIFIED')}
  assert.equal((await post(req)).status,400);assert.equal(calls,5);
 }finally{await new Promise(r=>worker.server.close(r));await rm(root,{recursive:true,force:true})}
});

test('recovers actual saved selection without repeating research or inference and binds original source title',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'production-source-recovery-'));let calls=0;
 try{
  const source={url:'https://theasc.com/articles/test-film',title:'Test Film interview',content:'Production evidence '.repeat(100),sha256:'a'.repeat(64),fetchedAt:new Date().toISOString()};
  const selection={summary:'Test',findings:[],nextActions:[],draft:{topics:[{title:'Тема',angle:'Профессиональный подход',workTitle:'Непроверенный перевод',originalWorkTitle:'Test Film',sourceUrls:[source.url]}]}};
  await writeFile(join(dir,'publication-history.json'),JSON.stringify({entries:[{text:'Old post'}],reserved:[]}));
  await writeFile(join(dir,'discovered-sources.json'),JSON.stringify({sources:[source]}));
  await writeFile(join(dir,'topic-response.json'),JSON.stringify({model:'test-local',approved:false,published:false,response:{done_reason:'stop',message:{content:JSON.stringify(selection)}}}));
  await generateAutonomousLocalCarousel({publicationDate:'2026-11-30',sourceReviewer:async(report,context)=>({report,review:{},changes:[],scope:'test-only'}),env:{PERSONA_PRODUCTION_RECOVERY_DIR:dir,PERSONA_CAROUSEL_VISION_MODEL:'test-local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435'},historyLoader:async()=>{throw Error('Must not reload')},discover:async()=>{throw Error('Must not repeat')},generate:async(prompt,model,options)=>{calls++;assert.equal(options.target,'carousel');assert.equal(JSON.parse(prompt).input.selectedTopic.workTitle,'Test Film');return {draft:{title:'Production'},readiness:{content:'AUTHOR_REVIEW_REQUIRED'}}}});
  assert.equal(calls,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('source/editorial pass applies only bounded model text patches and preserves assets, citations and originals',async()=>{
 const context={task:'Keep participant context',sources:[{url:'https://theasc.com/articles/source',content:'The composer wrote a score. Another actual paragraph.'}],visualAssets:[1,2,3,4,5].map(i=>({id:'asset-'+i}))};
 const report={summary:'Draft',findings:[],nextActions:[],draft:{title:'История',angle:'Ремесло',caption:'Подпись.',musicProposal:'Права неизвестны.',slides:[1,2,3,4,5].map(i=>({headline:'Факт '+i,body:'Пояснение.',sourceUrls:[context.sources[0].url],assetId:'asset-'+i}))}},before=JSON.stringify(report);
 const patch={path:'slides.0.headline',original:'Факт 1',value:'Конкретный факт',reason:'Уточнение по первоисточнику',sourceParagraph:0};
 const options={model:'local',localInference:{},generate:async(prompt,model,options)=>{assert.equal(options.target,'source-check');assert.ok(JSON.parse(prompt).sources[0].text.includes('composer'));const branches=options.responseSchema.properties.draft.properties.patches.properties;assert.equal(Object.keys(branches).length,16);assert.equal(branches['slides.0.headline'].properties.original.const,'Факт 1');assert.ok(!branches['slides.0.assetId'].properties.value.enum.includes('asset-2'));assert.equal(JSON.parse(prompt).input.productionRequirements,context.task);assert.ok(Object.hasOwn(JSON.parse(prompt).input,'editorialFeedback'));return {draft:{status:'REVISION_PROPOSED',patches:[patch]}}}};
 const scoped=await reviewLocalCarouselSources(report,context,{...options,correctionPaths:['slides.0.headline','slides.0.body'],generate:async(prompt,model,opts)=>{assert.equal(Object.keys(opts.responseSchema.properties.draft.properties.patches.properties).length,2);assert.ok(opts.maxOutputTokens<=900);return {draft:{status:'REVISION_PROPOSED',patches:[patch]}}}});assert.equal(scoped.changes.length,1);assert.deepEqual(scoped.report.draft.slides.slice(1),report.draft.slides.slice(1));
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,correctionPaths:['approvals.content']}),/scoped/);
 const imagePatch={...patch,path:'slides.0.assetId',original:'asset-1',value:'replacement-notes',reason:'Critic found that piano keys contradict the instrument described.'};
 const imageContext={...context,visualAssets:[...context.visualAssets,{id:'replacement-notes',description:'Music manuscript on a table; generic illustration.'}]};
 const imageResult=await reviewLocalCarouselSources(report,imageContext,{...options,generate:async prompt=>{assert.ok(JSON.parse(prompt).input.visualAssets.some(a=>a.id==='replacement-notes'));return {draft:{status:'REVISION_PROPOSED',patches:[imagePatch]}}}});assert.equal(imageResult.report.draft.slides[0].assetId,'replacement-notes');assert.equal(JSON.stringify(report),before);
 const visualOnly=await reviewLocalCarouselSources(report,imageContext,{...options,reviewScope:'visual-assets',assetIndices:[0],generate:async(prompt,model,opts)=>{const cases=opts.responseSchema.properties.draft.properties.patches.properties;assert.deepEqual(Object.keys(cases),['slides.0.assetId']);assert.ok(!cases['slides.0.assetId'].properties.value.enum.includes('asset-1'));assert.ok(opts.maxOutputTokens<=700);return {draft:{status:'REVISION_PROPOSED',patches:[imagePatch]}}}});assert.equal(visualOnly.report.draft.slides[0].headline,report.draft.slides[0].headline);assert.equal(visualOnly.report.draft.caption,report.draft.caption);assert.match(visualOnly.scope,/VISUAL_ASSET/);
 await assert.rejects(reviewLocalCarouselSources(report,imageContext,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{...imagePatch,value:'invented-download'}]}})}),/asset/);
 const {path:mapPath,...mapValue}=patch;
 const mapped=await reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:{[mapPath]:mapValue}}})});assert.equal(mapped.changes.length,1);assert.equal(mapped.report.draft.slides[0].headline,patch.value);
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:{'approvals.content':mapValue}}})}),/correction/);
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[patch,patch]}})}),/correction/);
 const result=await reviewLocalCarouselSources(report,context,options);assert.equal(result.report.draft.slides[0].headline,patch.value);assert.equal(JSON.stringify(report),before);assert.equal(result.approved,false);assert.deepEqual(result.report.draft.slides.slice(1),report.draft.slides.slice(1));
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{...patch,path:'approvals.content'}]}})}),/correction/);
 const checkedRevision=await reviewLocalCarouselSources(report,context,{...options,editorialFeedback:'Rewrite already applied',editorialRevisionApplied:true,generate:async()=>({draft:{status:'NO_CHANGE_NEEDED',patches:[]}})});assert.equal(checkedRevision.changes.length,0);assert.equal(checkedRevision.approved,false);
 const unchanged=await reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{...patch,value:patch.original}, {...patch,path:'slides.1.headline',original:'Факт 2',value:'Другой факт'}]}})});assert.equal(unchanged.changes.length,1);assert.equal(unchanged.unchangedObservations.length,1);assert.equal(unchanged.report.draft.slides[0].headline,'Факт 1');assert.equal(unchanged.approved,false);
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,editorialFeedback:'Нужно исправить обложку',generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{...patch,value:patch.original}]}})}),/did not resolve/);
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{...patch,original:'Stale',value:'Stale'}]}})}),/match/);
 await assert.rejects(reviewLocalCarouselSources(report,context,{...options,generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{...patch,original:'Not current copy'}]}})}),/match/);
});

test('completed writer and completed editorial stage resume without repeating completed model work',async()=>{
 const {createHash}=await import('node:crypto'),hash=v=>createHash('sha256').update(typeof v==='string'?v:JSON.stringify(v)).digest('hex');
 const dir=await mkdtemp(join(tmpdir(),'writer-stage-resume-'));let reviews=0;const saved={};
 try{
  const source={url:'https://theasc.com/articles/fixture',content:'Actual fixture evidence. Keanu Reeves.'},context={input:{autonomous:true,publicationDate:'2026-11-30',selectedTopic:{workTitle:'Film'}},sources:[source],visualAssets:[1,2,3,4,5].map(i=>({id:'asset-'+i}))};
  const report={draft:{title:'Fixture',angle:'Fixture angle',caption:'Fixture caption.',musicProposal:'Rights unknown.',publicationDate:'2026-11-30',slides:[1,2,3,4,5].map(i=>({headline:i===1?'Film':'Detail '+i,body:i===1?'Композитор объясняет деталь.':'Complete detail.',sourceUrls:[source.url],assetId:'asset-'+i})),grounding:[1,2,3,4,5].map(index=>({index,sourceUrl:source.url,quote:'Actual fixture'}))},readiness:{content:'AUTHOR_REVIEW_REQUIRED'}};
  await writeFile(join(dir,'autonomous-context.json'),JSON.stringify(context));await writeFile(join(dir,'writer-result.json'),JSON.stringify(report));await writeFile(join(dir,'writer-stage.json'),JSON.stringify({kind:'LOCAL_WRITER_STAGE',status:'COMPLETED',reportSha256:hash(report),approved:false,published:false}));
  const options={publicationDate:'2026-11-30',env:{PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:dir,PERSONA_CAROUSEL_VISION_MODEL:'local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435'},generate:async()=>{throw Error('Must not repeat writer')},historyLoader:async()=>{throw Error('Must not reload history')},discover:async()=>{throw Error('Must not repeat research')},sourceReviewer:async report=>{reviews++;return {report,review:{summary:'Checked'},changes:[],scope:'SAME_MODEL'}},onEvidence:async(n,v)=>{saved[n]=v}};
  const result=await generateAutonomousLocalCarousel(options);assert.equal(reviews,1);assert.equal(result.sourceEditorialReview.completed,true);
  const completed=join(dir,'completed');await mkdir(completed);const raw=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value:result,approved:false,published:false});
  await writeFile(join(completed,'draft.json'),raw);await writeFile(join(completed,'execution.json'),JSON.stringify({kind:'LOCAL_UNCONFIRMED_DRAFT',status:'PASS',stdout:JSON.stringify(result),artifacts:[{path:'draft.json',sha256:hash(raw)}]}));await writeFile(join(completed,'autonomous-context.json'),JSON.stringify(context));await writeFile(join(completed,'source-editorial-review.json'),JSON.stringify(saved['source-editorial-review']));
  const again=await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed},sourceReviewer:async()=>{throw Error('Must not repeat finished editorial review')}});assert.equal(again.sourceEditorialReview.completed,true);assert.equal(reviews,1);
  const feedbackPath=join(dir,'feedback.json');await writeFile(feedbackPath,JSON.stringify({producerSha256:hash(raw),publicationDate:'2026-11-30',remarks:['Clarify professional context using the actual source.']}));
  const feedbackOptions={...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed,PERSONA_EDITORIAL_FEEDBACK_FILE:feedbackPath},sourceReviewer:async(value,ctx,opts)=>{reviews++;assert.match(opts.editorialFeedback,/Clarify professional/);if(reviews===2)throw Error('SOURCE_COVER_CONTEXT: restore participant role');return {report:value,review:{summary:'Remarks checked'},changes:[],scope:'SAME_MODEL'}}};
  await generateAutonomousLocalCarousel(feedbackOptions);assert.equal(reviews,3,'new remarks invalidate only editorial stage; invalid proposal has one bounded retry');
  await writeFile(feedbackPath,JSON.stringify({producerSha256:'0'.repeat(64),publicationDate:'2026-11-30',remarks:['Clarify context.']}));await assert.rejects(generateAutonomousLocalCarousel(feedbackOptions),/feedback does not match/);assert.equal(reviews,3);
  await writeFile(feedbackPath,JSON.stringify({producerSha256:hash(raw),publicationDate:'2026-11-30',remarks:['Clarify professional context.']}));
  for(const message of ['Local draft output budget exhausted','Invalid local draft result']){let attempts=0;await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed,PERSONA_EDITORIAL_FEEDBACK_FILE:feedbackPath},sourceReviewer:async(value,ctx,opts)=>{attempts++;assert.equal(opts.outputTokenBudget,attempts===1?2200:2400);if(attempts===1)throw Error(message);return {report:value,review:{summary:'Structured response repaired'},changes:[],scope:'SAME_MODEL'}}});assert.equal(attempts,2)}
  const glyphDir=join(dir,'glyph-blocked');await mkdir(glyphDir);const blockedReport={...report,draft:{...report.draft,caption:'В кадре Кeanu Reeves.'},readiness:{content:'BLOCKED',problems:['MIXED_CYRILLIC_GLYPHS']}};const blockedRaw=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value:blockedReport,approved:false,published:false});await writeFile(join(glyphDir,'draft.json'),blockedRaw);await writeFile(join(glyphDir,'execution.json'),JSON.stringify({kind:'LOCAL_UNCONFIRMED_DRAFT',status:'BLOCKED',technicalStatus:'COMPLETED',contentStatus:'BLOCKED',stdout:JSON.stringify(blockedReport),artifacts:[{path:'draft.json',sha256:hash(blockedRaw)}]}));await writeFile(join(glyphDir,'autonomous-context.json'),JSON.stringify(context));
  const repaired=await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:glyphDir},sourceReviewer:async value=>{assert.equal(value.draft.caption,'В кадре Keanu Reeves.');return {report:value,review:{summary:'Checked actual source'},changes:[],scope:'SAME_MODEL'}}});assert.equal(repaired.readiness.content,'AUTHOR_REVIEW_REQUIRED');assert.equal(JSON.parse(await readFile(join(glyphDir,'draft.json'),'utf8')).value.draft.caption,'В кадре Кeanu Reeves.');
  const interrupted=join(dir,'interrupted-editor');await mkdir(interrupted);const marked={...report,sourceEditorialReview:{completed:true,reviewSha256:'a'.repeat(64)}};await writeFile(join(interrupted,'autonomous-context.json'),JSON.stringify(context));await writeFile(join(interrupted,'writer-result.json'),JSON.stringify(marked));await writeFile(join(interrupted,'writer-stage.json'),JSON.stringify({kind:'LOCAL_WRITER_STAGE',status:'COMPLETED',reportSha256:hash(marked),approved:false,published:false}));let checkedAgain=0;await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:interrupted},sourceReviewer:async value=>{checkedAgain++;return {report:value,review:{summary:'Interrupted editorial stage completed now'},changes:[],scope:'SAME_MODEL'}}});assert.equal(checkedAgain,1,'a parent marker does not prove this interrupted editorial stage completed');
  const revisionFeedback=join(dir,'revision-feedback.json');await writeFile(revisionFeedback,JSON.stringify({producerSha256:hash(raw),publicationDate:'2026-11-30',remarks:['Clarify the professional mechanism.'],scope:'editorial-revision',presentation:{creamLowerPanel:'light'},titleAlias:{originalTitle:'Film',title:'Фильм',sourceUrl:'https://www.kinobusiness.com/movies/example/',lookupFailure:{status:'UNAVAILABLE',sourceUrl:'https://www.kinobusiness.com/movies/example/',attempts:2}}}));let revisionWrites=0,revisionChecks=0;
  const revision=await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed,PERSONA_EDITORIAL_FEEDBACK_FILE:revisionFeedback},generate:async(prompt,model,opts)=>{revisionWrites++;assert.equal(opts.resumeCheckpoint.contextSha256,hash((await import('./persona-reference-intelligence.mjs')).isolateLocalDraftContext(prompt,'carousel')));assert.equal(opts.target,'carousel');assert.ok(opts.resumeCheckpoint);assert.match(opts.revisionNotes,/mechanism/);const next=structuredClone(report);next.draft.slides[1].headline='Revised detail';return next},sourceReviewer:async value=>{revisionChecks++;return {report:value,review:{summary:'Separate source check'},changes:[],scope:'SAME_MODEL'}}});assert.equal(revisionWrites,1);assert.equal(revisionChecks,1);assert.equal(revision.draft.presentation.creamLowerPanel,'light');assert.deepEqual(revision.draft.productionWarnings,['LOCALIZED_TITLE_SOURCE_UNAVAILABLE']);assert.equal(saved['localized-title-source'].usedLocalizedTitle,false);assert.equal(await readFile(join(completed,'draft.json'),'utf8'),raw);
  await assert.rejects(generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed,PERSONA_EDITORIAL_FEEDBACK_FILE:revisionFeedback},generate:async()=>{const same=structuredClone(report);same.draft.slides=same.draft.slides.map(s=>Object.fromEntries(Object.entries(s).reverse()));return same},sourceReviewer:async()=>{throw Error('Must not review an unchanged revision')}}),/did not resolve/);
  const photoFeedback=join(dir,'revision-photos.json');await writeFile(photoFeedback,JSON.stringify({...JSON.parse(await readFile(revisionFeedback,'utf8')),assetIndices:[0,1,2,3,4]}));let imageCalls=0;
  const withPhotos=await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed,PERSONA_EDITORIAL_FEEDBACK_FILE:photoFeedback,PERSONA_CAROUSEL_FREE_IMAGES:'1'},imageDiscoverer:async(r,c,indices)=>{imageCalls++;assert.deepEqual(indices,[0,1,2,3,4]);const assets=indices.map(i=>({id:'new-photo-'+i}));c.visualAssets.push(...assets);c.imageAssets=assets;return assets},generate:async prompt=>{const c=JSON.parse(prompt);assert.ok(c.visualAssets.every(a=>a.id.startsWith('new-photo-')));const next=structuredClone(report);next.draft.slides.forEach((s,i)=>s.assetId='new-photo-'+i);next.draft.slides[0].headline='A concrete new hook';return next},sourceReviewer:async value=>({report:value,review:{},changes:[],scope:'SAME_MODEL'})});assert.equal(imageCalls,1);assert.equal(withPhotos.draft.slides[2].assetId,'new-photo-2');assert.equal(await readFile(join(completed,'draft.json'),'utf8'),raw);
  await assert.rejects(generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:completed,PERSONA_EDITORIAL_FEEDBACK_FILE:photoFeedback,PERSONA_CAROUSEL_FREE_IMAGES:'1'},imageDiscoverer:async()=>Array.from({length:5},()=>({id:'one-photo'})),generate:async()=>{throw Error('Must not write with insufficient distinct photos')}}),/five distinct/);
  await writeFile(join(dir,'source-check-response-2.json'),JSON.stringify({model:'local',response:{done_reason:'stop',message:{content:JSON.stringify({summary:'Checked saved evidence',findings:[],nextActions:[],draft:{status:'REVISION_PROPOSED',patches:[{path:'slides.0.body',original:report.draft.slides[0].body,value:report.draft.slides[0].body,reason:'Verified unchanged field',sourceParagraph:0},{path:'slides.1.headline',original:'Detail 2',value:'Concrete detail',reason:'Source wording',sourceParagraph:0}]}})}}}));
  const recovered=await generateAutonomousLocalCarousel({...options,sourceReviewer:reviewLocalCarouselSources});assert.equal(recovered.draft.slides[1].headline,'Concrete detail');assert.equal(saved['source-review-recovery'].modelCalls,0);assert.equal(recovered.sourceEditorialReview.completed,true);
  await writeFile(join(dir,'writer-result.json'),JSON.stringify({...report,summary:'Tampered'}));await assert.rejects(generateAutonomousLocalCarousel(options),/checkpoint/);assert.equal(reviews,3);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('pending verified production excludes duplicate topics without becoming publication history',async()=>{
 const {createHash}=await import('node:crypto'),dir=await mkdtemp(join(tmpdir(),'production-history-'));
 try{const input=join(dir,'published.json');await writeFile(input,JSON.stringify({posts:[{status:'PUBLISHED',text:'Prior actual post'}]}));const run=join(dir,'jobs','20261130','run','11111111-1111-4111-8111-111111111111-TASK');await mkdir(run,{recursive:true});const raw=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',approved:false,published:false,value:{draft:{title:'Fixture reserved unique topic',slides:[{sourceUrls:['https://theasc.com/articles/reserved-film']}]}}});await writeFile(join(run,'draft.json'),raw);await writeFile(join(run,'execution.json'),JSON.stringify({status:'PASS',kind:'LOCAL_UNCONFIRMED_DRAFT',artifacts:[{path:'draft.json',sha256:createHash('sha256').update(raw).digest('hex')}]}));
 await writeFile(join(run,'producer-receipt.json'),JSON.stringify({status:'READY_FOR_RENDER',technicalStatus:'WRITER_COMPLETED',approved:false,published:false,kind:'LOCAL_UNCONFIRMED_DRAFT',stdout:JSON.stringify(JSON.parse(raw).value),artifacts:[{path:'draft.json',sha256:createHash('sha256').update(raw).digest('hex')}]}));
 await rm(join(run,'execution.json'));
 const result=await loadLocalPublicationHistory(input,{productionRoot:join(dir,'jobs')});assert.ok(result.reserved.includes('Fixture reserved unique topic'));assert.ok(result.previousUrls.includes('https://theasc.com/articles/reserved-film'));assert.equal(result.entries.length,1);assert.equal(result.entries[0].text,'Prior actual post');
 await writeFile(join(run,'draft.json'),raw+' ');const changed=await loadLocalPublicationHistory(input,{productionRoot:join(dir,'jobs')});assert.ok(!changed.reserved.includes('Fixture reserved unique topic'));
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('unused saved actual source can be reused with its original fetch time without network',async()=>{
 let calls=0;const cached={url:'https://theasc.com/articles/unused',title:'Actual source',content:'Actual fetched paragraph. '.repeat(60),sha256:'a'.repeat(64),fetchedAt:new Date().toISOString()};
 const result=await discoverLocalEditorialSources({cachedSources:[cached],fetchImpl:async()=>{calls++;throw Error('Network should not be needed')}});assert.equal(calls,0);assert.equal(result.cache.hit,true);assert.equal(result.sources[0].fetchedAt,cached.fetchedAt);assert.equal(result.approved,false);
 await assert.rejects(discoverLocalEditorialSources({cachedSources:[cached],previousUrls:[cached.url],fetchImpl:async()=>{calls++;throw Error('Unavailable')}}),/No actual/);assert.ok(calls>0,'used sources cannot be recycled as a new story');
});

test('source editorial corrections cannot remove participant context from an autonomous cover',async()=>{
 const context={input:{autonomous:true},sources:[{url:'https://theasc.com/articles/source',content:'The composer wrote the score.'}],visualAssets:[]},report={draft:{slides:[{headline:'Film',body:'Композитор объясняет приём.'}]}};
 await assert.rejects(reviewLocalCarouselSources(report,context,{model:'local',localInference:{},editorialFeedback:'Keep source-supported professional context',generate:async()=>({draft:{status:'REVISION_PROPOSED',patches:[{path:'slides.0.body',original:'Композитор объясняет приём.',value:'Важны чувства героев.',reason:'Proposed change',sourceParagraph:0}]}})}),/SOURCE_COVER_CONTEXT/);assert.equal(report.draft.slides[0].body,'Композитор объясняет приём.');
});

test('free image query is generated by Persona; only discovered candidates enter image-only editor',async()=>{
 const {discoverCarouselImages}=await import('./persona-carousel-research.mjs');let seen;
 const evidence=[];const context={sources:[{content:'Source evidence'}],visualAssets:[{id:'library-piano-key'}]};
 const report={draft:{slides:[{headline:'Existing text',body:'Existing body'}]}};
 const result=await discoverCarouselImages(report,context,[0],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/test/run'},editorialFeedback:'actual critic',onEvidence:async(n,v)=>evidence.push(n),generate:async(prompt)=>{seen=JSON.parse(prompt);return {draft:{queries:[{index:0,query:'query from local model'}]}}},search:async(query)=>{assert.equal(query,'query from local model');return [{id:'commons-'+ 'a'.repeat(64),sha256:'a'.repeat(64),title:'Actual result',description:'Real metadata'}]}});
 assert.equal(seen.input.slides[0].headline,'Existing text');assert.equal(result.length,1);assert.equal(context.visualAssets.length,2);assert.equal(context.visualAssets[1].id,result[0].id);assert.ok(evidence.includes('image-discovery'));assert.equal(report.draft.slides[0].headline,'Existing text');
 await assert.rejects(discoverCarouselImages(report,context,[0],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/test/run'},onEvidence:async()=>{},generate:async()=>({draft:{queries:[{index:4,query:'wrong'}]}})}),/query/i);
});

test('completed image query checkpoint resumes without another model call and rejects changed input',async()=>{
 const {createHash}=await import('node:crypto');const {discoverCarouselImages}=await import('./persona-carousel-research.mjs');const dir=await mkdtemp(join(tmpdir(),'query-resume-'));
 const report={draft:{slides:[{headline:'Original',body:'Body'}]}},feedback='actual critic',hash=v=>createHash('sha256').update(v).digest('hex');
 try{const checkpoint={version:1,model:'local',draftSha256:hash(JSON.stringify(report.draft)),feedbackSha256:hash(feedback),indices:[0],choice:{draft:{queries:[{index:0,query:'Local result'}]}}};await writeFile(join(dir,'image-query-selection.json'),JSON.stringify(checkpoint));
 const opts={model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:dir,PERSONA_IMAGE_QUERY_RECOVERY_DIR:dir},editorialFeedback:feedback,generate:async()=>{throw Error('Repeated model inference')},search:async()=>[{id:'commons-fixture',title:'Actual',description:'Metadata'}]};await discoverCarouselImages(report,{visualAssets:[]},[0],opts);await assert.rejects(discoverCarouselImages(report,{visualAssets:[]},[0],{...opts,editorialFeedback:'different'}),/checkpoint/i);
 await writeFile(join(dir,'image-query-refinement.json'),JSON.stringify({...checkpoint,choice:{draft:{queries:[{index:0,query:'Refined query'}]}}}));await discoverCarouselImages(report,{visualAssets:[]},[0],{...opts,search:async q=>{assert.equal(q,'Refined query');return [{id:'actual',title:'Actual',description:'Metadata'}]}});await assert.rejects(discoverCarouselImages(report,{visualAssets:[]},[0],{...opts,search:async()=>[]}),/VISUAL_ASSET_MISSING/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('empty image search gets one local query refinement, retains evidence and never writes public copy',async()=>{
 const {discoverCarouselImages}=await import('./persona-carousel-research.mjs');let calls=0;const evidence=[];const report={draft:{slides:[{headline:'Actual story',body:'Original copy'}]}},context={visualAssets:[],sources:[]};
 const assets=await discoverCarouselImages(report,context,[0],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/test/run'},generate:async p=>{calls++;if(calls===2)assert.ok(JSON.parse(p).input.failedQueries);return {draft:{queries:[{index:0,query:calls===1?'too many query terms':'choir'}]}}},search:async q=>q==='choir'?[{id:'actual',title:'Choir',description:'Source photo'}]:[],onEvidence:async(n,v)=>evidence.push([n,v])});assert.equal(calls,2);assert.equal(assets.length,1);assert.equal(report.draft.slides[0].body,'Original copy');assert.ok(evidence.some(([n])=>n==='image-query-refinement'));
 await assert.rejects(discoverCarouselImages(report,{visualAssets:[]},[0],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/test/run'},generate:async()=>({draft:{queries:[{index:0,query:'nothing'}]}}),search:async()=>[]}),/VISUAL_ASSET_MISSING/);
});
test('partial retrieval refines only missing indices and saves a complete recoverable selection',async()=>{
 const {discoverCarouselImages}=await import('./persona-carousel-research.mjs');let calls=0,saved;
 const result=await discoverCarouselImages({draft:{slides:[{headline:'First'},{headline:'Second'}]}},{visualAssets:[]},[0,1],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/test/run'},generate:async(p,m,o)=>{calls++;if(calls===1)return {draft:{queries:[{index:0,query:'available'},{index:1,query:'missing'}]}};assert.equal(o.responseSchema.properties.draft.properties.queries.minItems,1);assert.deepEqual(o.responseSchema.properties.draft.properties.queries.items.properties.index.enum,[1]);return {draft:{queries:[{index:1,query:'revised'}]}}},search:async q=>q==='missing'?[]:[{id:q,title:q,description:q}],onEvidence:async(n,v)=>{if(n==='image-query-refinement')saved=v}});
 assert.equal(result.length,2);assert.equal(calls,2);assert.deepEqual(saved.choice.draft.queries,[{index:0,query:'available'},{index:1,query:'revised'}]);
});
test('query refinement selects a short source-grounded subject instead of repeating atmosphere',async()=>{
 const {discoverCarouselImages}=await import('./persona-carousel-research.mjs');let calls=0;
 await discoverCarouselImages({draft:{slides:[{headline:'Music'}]}},{sources:[{content:'The choir and orchestra recorded the score.'}],visualAssets:[]},[0],{model:'local',profile:{},env:{PERSONA_EDITORIAL_HANDOFF_DIR:'/test/run'},generate:async(p,m,o)=>{calls++;if(calls===1)return {draft:{queries:[{index:0,query:'cinematic room interior'}]}};const words=o.responseSchema.properties.draft.properties.queries.items.properties.query.enum;assert.ok(words.includes('choir'));assert.ok(!words.includes('interior'));return {draft:{queries:[{index:0,query:'choir'}]}}},search:async q=>q==='choir'?[{id:'actual',title:'Choir',description:'Source'}]:[]});assert.equal(calls,2);
});

test('configured browser transport preserves actual source bytes and provenance without a paid request',async()=>{
 const {fetchLocalEditorialPage}=await import('./persona-carousel-research.mjs');let browserCalls=0,nativeCalls=0;
 const source=await fetchLocalEditorialPage('https://www.carterburwell.com/projects/example/',{env:{PERSONA_PUBLIC_SOURCE_TRANSPORT:'chromium'},fetchImpl:async()=>{nativeCalls++;throw Error('DNS unavailable')},browserFetch:async(url)=>{browserCalls++;return {bytes:Buffer.from('<title>Actual source</title><article><p>'+('Real primary evidence. '.repeat(60))+'</p></article>'),url,status:200,headers:{}}}});
 assert.equal(browserCalls,1);assert.equal(nativeCalls,0);assert.equal(source.retrievalMethod,'chromium-public-source');assert.match(source.sha256,/^[a-f0-9]{64}$/);assert.ok(source.content.includes('Real primary evidence'));
 await assert.rejects(fetchLocalEditorialPage('https://private.invalid/',{env:{PERSONA_PUBLIC_SOURCE_TRANSPORT:'chromium'},browserFetch:async()=>{throw Error('should not run')}}),/Untrusted/);
});

test('story-specific imagery cannot leak into an unrelated publication or resumed context',()=>{
 const assets=[{id:'fridge-1'},{id:'library-piano-key'},{id:'actual-source'}];
 assert.deepEqual(selectTopicVisualAssets(assets,{originalWorkTitle:'Good Fortune'}).map(a=>a.id),['library-piano-key','actual-source']);
 assert.equal(selectTopicVisualAssets(assets,{originalWorkTitle:'No Country for Old Men'}).length,3);
});

test('only a SHA-bound WORK_CONTEXT_MISSING checkpoint can resume into source repair',async()=>{
 const {createHash}=await import('node:crypto'),hash=s=>createHash('sha256').update(s).digest('hex');const dir=await mkdtemp(join(tmpdir(),'work-context-recovery-'));
 try{const source={url:'https://theasc.com/articles/fixture',content:'Actual source evidence. The composer explains the film.'};const context={input:{autonomous:true,publicationDate:'2026-12-01',selectedTopic:{workTitle:'Film'}},sources:[source],visualAssets:[1,2,3,4,5].map(i=>({id:'asset-'+i}))};
 const value={draft:{title:'Тема',angle:'Ремесло',caption:'Подпись.',musicProposal:'Права неизвестны.',publicationDate:'2026-12-01',slides:[1,2,3,4,5].map(i=>({headline:'Наблюдение '+i,body:'Композитор объясняет деталь.',assetId:'asset-'+i,sourceUrls:[source.url]})),grounding:[1,2,3,4,5].map(index=>({index,sourceUrl:source.url,quote:'Actual source evidence.'}))},readiness:{content:'BLOCKED',problems:['WORK_CONTEXT_MISSING']}};
 const raw=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value,approved:false,published:false});await writeFile(join(dir,'draft.json'),raw);await writeFile(join(dir,'autonomous-context.json'),JSON.stringify(context));await writeFile(join(dir,'execution.json'),JSON.stringify({kind:'LOCAL_UNCONFIRMED_DRAFT',status:'BLOCKED',technicalStatus:'COMPLETED',contentStatus:'BLOCKED',stdout:JSON.stringify(value),artifacts:[{path:'draft.json',sha256:hash(raw)}]}));
 const bounded=await reviewLocalCarouselSources(value,context,{model:'fixture',localInference:{},correctionPaths:['slides.0.headline'],generate:async(p,m,o)=>{assert.equal(JSON.parse(p).input.selectedTopic.workTitle,'Film');assert.ok(o.responseSchema.properties.draft.properties.patches.properties['slides.0.headline']);return {draft:{status:'REVISION_PROPOSED',patches:{'slides.0.headline':{original:value.draft.slides[0].headline,value:'Film: конкретное наблюдение',reason:'Restore source context',sourceParagraph:0}}}}}});assert.equal(bounded.changes.length,1);
 let calls=0;const options={publicationDate:'2026-12-01',env:{PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:dir,PERSONA_CAROUSEL_VISION_MODEL:'local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435'},generate:async()=>{throw Error('Do not repeat completed writer')},sourceReviewer:async report=>{calls++;assert.equal(report.readiness.content,'SOURCE_REPAIR_PENDING');const next=structuredClone(report);next.draft.slides[0].headline='Film: конкретное наблюдение';return {report:next,changes:[{path:'slides.0.headline'}],review:{},scope:'SAME_MODEL'}}};
 const result=await generateAutonomousLocalCarousel(options);assert.equal(calls,1);assert.equal(result.readiness.content,'AUTHOR_REVIEW_REQUIRED');assert.equal(await readFile(join(dir,'draft.json'),'utf8'),raw);
 const automatic=await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:undefined},historyLoader:async()=>({entries:[],reserved:[],previousUrls:[],sourceSha256:'b'.repeat(64)}),discover:async()=>({sources:[{...source,title:'Film',content:source.content+' Film.'}]}),generate:async(p,m,o)=>o.target==='topics'?{draft:{topics:[{title:'Topic',angle:'Technique',workTitle:'Film',originalWorkTitle:'Film',sourceUrls:[source.url]}]}}:(()=>{const v=structuredClone(value);v.draft.slides.forEach((s,i)=>s.assetId=JSON.parse(p).visualAssets[i].id);return v})()});assert.equal(automatic.readiness.content,'AUTHOR_REVIEW_REQUIRED');assert.deepEqual(automatic.draft.slides.slice(1).map(s=>[s.headline,s.body]),value.draft.slides.slice(1).map(s=>[s.headline,s.body]));
 await assert.rejects(generateAutonomousLocalCarousel({...options,sourceReviewer:async report=>({report,changes:[],review:{},scope:'SAME_MODEL'})}),/WORK_CONTEXT_MISSING/);
 const pending=join(dir,'pending');await mkdir(pending);await assert.rejects(generateAutonomousLocalCarousel({...options,onEvidence:async(n,v)=>writeFile(join(pending,n+'.json'),JSON.stringify(v)),sourceReviewer:async()=>{throw Error('Interrupted source review')}}),/Interrupted/);assert.deepEqual(JSON.parse(await readFile(join(pending,'writer-result.json'),'utf8')).readiness.problems,['WORK_CONTEXT_MISSING']);const resumed=await generateAutonomousLocalCarousel({...options,env:{...options.env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:pending}});assert.equal(resumed.readiness.content,'AUTHOR_REVIEW_REQUIRED');

 }finally{await rm(dir,{recursive:true,force:true})}
});

test('twenty actual-length photo IDs fit the real source-review preflight',async()=>{
 const {createHash}=await import('node:crypto'),{generateLocalDraft}=await import('./persona-reference-intelligence.mjs');const assets=Array.from({length:20},(_,i)=>({id:'commons-'+createHash('sha256').update(String(i)).digest('hex')}));
 const context={sources:[{url:'https://theasc.com/articles/fixture',content:'Actual source evidence.'}],visualAssets:assets};
 const report={draft:{title:'Музыка',angle:'Процесс',caption:'Публичное пояснение к истории. '.repeat(20),musicProposal:'Права требуют проверки.',slides:Array.from({length:5},(_,i)=>({headline:('Деталь '+i+' ').repeat(8).trim(),body:'Композитор обсуждает музыку. '.repeat(3).trim(),assetId:assets[i*4].id,sourceUrls:[context.sources[0].url]}))}};
 const result=await reviewLocalCarouselSources(report,context,{model:'fixture',localInference:{},generate:async(p,m,o)=>{await assert.rejects(generateLocalDraft(p,m,{endpoint:'http://127.0.0.1:11435',target:'source-check',responseSchema:o.responseSchema,totalBudgetMs:0}),/deadline/);return {draft:{status:'NO_CHANGE_NEEDED',patches:{}}}}});assert.equal(result.changes.length,0);
 const duplicatePool=report.draft.slides.flatMap(s=>Array.from({length:4},()=>assets.find(a=>a.id===s.assetId)));await reviewLocalCarouselSources(report,{...context,visualAssets:duplicatePool},{model:'fixture',localInference:{},generate:async(p,m,o)=>{await assert.rejects(generateLocalDraft(p,m,{endpoint:'http://127.0.0.1:11435',target:'source-check',responseSchema:o.responseSchema,totalBudgetMs:0}),/deadline/);return {draft:{status:'NO_CHANGE_NEEDED',patches:{}}}}});
});
