import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {indexReferences,retrieveReferenceFrames,validateFrameFeatures,describeReferenceFrame,referenceProviderOptions,referenceMemoryGuard,generateLocalDraft,localDraftProblems,isolateLocalDraftContext,localCarouselSchema,localDraftRevisionDiagnostics,repairSourceNameGlyphs} from './persona-reference-intelligence.mjs';
import {FOLDERS} from './persona-yandex-library.mjs';
const feature={dimension:'typography',status:'observed',observation:'Классическая типографика',application:'Крупный заголовок'};
const opinion={features:[feature],tags:['типографика','заголовок']};
test('carousel writer prompt uses the shared article limit instead of the obsolete short caption limit',async()=>{
 const source=await readFile(new URL('./persona-reference-intelligence.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(source,/caption до 700 знаков/u);
 assert.ok(source.includes('${CAPTION_MAX}'));
});
test('topic selection accepts a bounded schema/token budget without loading another provider',async()=>{
 let seen;const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}let b='';req.on('data',x=>b+=x);req.on('end',()=>{seen=JSON.parse(b);res.end(JSON.stringify({message:{content:JSON.stringify({summary:'Choice',findings:[],nextActions:[],draft:{topics:[]}})}}))})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await generateLocalDraft(JSON.stringify({task:'Choose from supplied sources'}),'test-local',{target:'topics',endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,maxOutputTokens:512,responseSchema:{type:'object'}});assert.equal(seen.options.num_predict,512);assert.deepEqual(seen.format,{type:'object'})}finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
});
test('independent production contexts exclude controller carryover without altering original sources',()=>{
 const raw=JSON.stringify({task:'New story',sources:[{url:'https://source.test'}],previousDraftExcerpt:'Old story',draft:{slides:['Old']},history:['Old'],input:{facts:['A']}});
 const clean=JSON.parse(isolateLocalDraftContext(raw,'carousel'));assert.equal(clean.previousDraftExcerpt,undefined);assert.equal(clean.draft,undefined);assert.equal(clean.history,undefined);assert.deepEqual(clean.input,{facts:['A']});assert.match(raw,/Old story/);
});
test('image-query schema receives retrieval instructions rather than public-copy revision',async()=>{
 let seen;const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}let b='';req.on('data',x=>b+=x);req.on('end',()=>{seen=JSON.parse(b);res.end(JSON.stringify({message:{content:JSON.stringify({summary:'Queries',findings:[],nextActions:[],draft:{queries:[]}})}}))})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await generateLocalDraft(JSON.stringify({task:'Find photos',input:{failedQueries:[]}}),'test-local',{target:'source-check',endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,maxOutputTokens:512,responseSchema:{type:'object',properties:{draft:{properties:{queries:{type:'array'}}}}}});assert.match(seen.messages[0].content,/ТОЛЬКО поисковые запросы/);assert.doesNotMatch(seen.messages[0].content,/Пиши body как/)}finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
});
test('autonomous copy must introduce its selected work and preserve exact bounded source anchors',()=>{
 const source={url:'https://theasc.com/articles/test',content:'First evidence. Second evidence. Third evidence. Fourth evidence. Final evidence.'},context={input:{autonomous:true,selectedTopic:{workTitle:'Тестовый фильм'}},sources:[source],visualAssets:[1,2,3,4,5].map(i=>({id:'asset-'+i}))};
 const draft={title:'Новая история',angle:'Угол',caption:'Подпись.',musicProposal:'Музыка, права неизвестны.',slides:[1,2,3,4,5].map(i=>({headline:i===1?'Фильм «Тестовый фильм»':'Новая мысль '+i,body:'Законченное пояснение.',sourceUrls:[source.url],assetId:'asset-'+i})),grounding:['First evidence.','Second evidence.','Third evidence.','Fourth evidence.','Final evidence.'].map((quote,i)=>({index:i+1,sourceUrl:source.url,quote}))};
 assert.deepEqual(localDraftProblems({draft},'carousel',context),[]);const bad=structuredClone(draft);bad.grounding[0].quote='Invented claim';bad.slides[0].headline='Без контекста';const errors=localDraftProblems({draft:bad},'carousel',context);assert.ok(errors.includes('WORK_CONTEXT_MISSING'));assert.ok(errors.includes('UNSUPPORTED_SOURCE_ANCHOR'));
});
test('carousel readiness requires distinct sourced slides, delivered asset selections and music proposal',()=>{
 const context={sources:[{url:'https://source.test/a'}],visualAssets:[1,2,3,4,5].map(i=>({id:'fridge-'+i}))};
 const draft={title:'Конкретная история',angle:'Профессиональное наблюдение',caption:'Подпись',musicProposal:'Авторский тон, права требуют подтверждения',slides:Array.from({length:5},(_,i)=>({headline:'Факт '+i,body:'Новая деталь',sourceUrls:['https://source.test/a'],assetId:'fridge-'+(i+1)}))};
 assert.deepEqual(localDraftProblems({draft},'carousel',context),[]);
 const mistranslated=structuredClone(draft);mistranslated.slides[0].body='Музыка написана на кельте.';
 assert.ok(localDraftProblems({draft:mistranslated},'carousel',{...context,sources:[{url:'https://source.test/a',content:'I wrote pieces for celesta.'}]}).some(p=>p.startsWith('SOURCE_TERM_MISMATCH')));
 assert.ok(!localDraftProblems({draft:mistranslated},'carousel',context).some(p=>p.startsWith('SOURCE_TERM_MISMATCH')),'No unsupported terminology claim without source evidence');
 assert.ok(localDraftProblems({draft:{...draft,slides:Array(5).fill(draft.slides[0])}},'carousel',context).includes('DUPLICATE_SLIDES'));
 assert.ok(localDraftProblems({draft:{...draft,caption:''}},'carousel',context).includes('CAPTION_MISSING'));
 const bad=structuredClone(draft);bad.slides[0].sourceUrls=['https://invented.test'];assert.ok(localDraftProblems({draft:bad},'carousel',context).includes('UNPROVIDED_SOURCE'));
 assert.ok(localDraftProblems({draft:{...draft,caption:'Pежиссёр рассказал историю.'}},'carousel',context).includes('MIXED_CYRILLIC_GLYPHS'));
 assert.ok(localDraftProblems({draft:{...draft,caption:'Мелодия на андском лютне.'}},'carousel',context).some(p=>p.startsWith('RUSSIAN_AGREEMENT')));
 const mixed=structuredClone(draft);mixed.slides[0].headline='Pежиссёр';assert.ok(localDraftProblems({draft:mixed},'carousel',context).includes('MIXED_CYRILLIC_GLYPHS'));
 assert.ok(localDraftProblems({draft:{...draft,caption:'SOURCE_PASS'}},'carousel',context).includes('PUBLIC_CAPTION_HAS_TECHNICAL_MARKERS'));
 const cut=structuredClone(draft);cut.slides[0].body='Бёруэлл рассматривал перкуссию, но она возвращала фильм в привычный жанр. Он выбрал протяжённые тона, которые не домин';
 assert.ok(localDraftProblems({draft:cut},'carousel',context).includes('COPY_LIMIT_TRUNCATION'));
 const long=structuredClone(draft);long.slides[0].body='Длинное пояснение. '.repeat(9);assert.ok(localDraftProblems({draft:long},'carousel',context).includes('SLIDE_COPY_INVALID'));
});
test('carousel uses two bounded own-draft passes and blocks incomplete final content',async()=>{
 const context={sources:[{url:'https://source.test/a'}],visualAssets:[1,2,3,4,5].map(i=>({id:'fridge-'+i}))},requests=[];
 const draft={title:'История',angle:'Кино',caption:'Подпись',musicProposal:'Авторская запись, права не утверждены',slides:Array.from({length:5},(_,i)=>({headline:'Факт '+i,body:'Деталь',sourceUrls:['https://source.test/a'],assetId:'fridge-'+(i+1)}))};
 const value={summary:'Наблюдение',findings:[],nextActions:[],draft};let incomplete=false;
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}let body='';req.on('data',c=>body+=c);req.on('end',()=>{requests.push(JSON.parse(body));res.end(JSON.stringify({done_reason:'stop',message:{content:JSON.stringify(incomplete?{...value,draft:{...draft,caption:''}}:value)}}))})});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{const options={endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,target:'carousel'};
  const checkpoints=[];const good=await generateLocalDraft(JSON.stringify(context),'test-local',{...options,onCheckpoint:async c=>checkpoints.push(c)});assert.deepEqual(checkpoints.map(c=>c.round),[1,2]);assert.ok(checkpoints.every(c=>c.approved===false&&/^[a-f0-9]{64}$/.test(c.contextSha256)));assert.equal(requests.length,2);assert.equal(good.readiness.content,'AUTHOR_REVIEW_REQUIRED');assert.equal(good.readiness.independence,'SAME_MODEL_NOT_INDEPENDENT');assert.equal(requests[0].options.num_predict,3600);assert.match(requests[1].messages[1].content,/ownDraft/);assert.match(requests[1].messages[0].content,/validationProblems.*invalidFragments/s);assert.match(requests[1].messages[0].content,/sources.*visualAssets/s);
  incomplete=true;const bad=await generateLocalDraft(JSON.stringify(context),'test-local',options);assert.equal(requests.length,4);assert.equal(bad.readiness.content,'BLOCKED');assert.ok(bad.readiness.problems.includes('CAPTION_MISSING'));
 }finally{server.closeAllConnections();await new Promise(done=>server.close(done))}
});
test('local structured drafts refuse truncated responses and retain no author approval',async()=>{
 let truncated=false;
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}req.resume();req.on('end',()=>res.end(JSON.stringify({done_reason:truncated?'length':'stop',message:{content:JSON.stringify({summary:'Наблюдение',findings:[],nextActions:[],draft:{approved:false}})}})))});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{const options={endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000};assert.equal((await generateLocalDraft('Provided public data','test-local',options)).draft.approved,false);truncated=true;await assert.rejects(generateLocalDraft('Provided data','test-local',options),/budget exhausted/);await assert.rejects(generateLocalDraft('x','bad:cloud',options));}
 finally{server.closeAllConnections();await new Promise(done=>server.close(done))}
});

test('a verified checkpoint resumes with one bounded correction rather than repeating production',async()=>{
 const {createHash}=await import('node:crypto');
 const context=JSON.stringify({task:'Complete this same story',sources:[{url:'https://source.test'}],visualAssets:[1,2,3,4,5].map(i=>({id:'fridge-'+i}))});
 const value={summary:'Сохранённая редакция',findings:[],nextActions:[],draft:{title:'Музыка в кино',angle:'Работа композитора',caption:'Публичная подпись',musicProposal:'Собственная запись, права на проверке',slides:[1,2,3,4,5].map(i=>({headline:'Наблюдение '+i,body:'Законченная мысль.',sourceUrls:['https://source.test'],assetId:'fridge-'+i,interpretation:false}))}};
 const checkpoint={version:1,round:2,model:'test-local',contextSha256:createHash('sha256').update(isolateLocalDraftContext(context,'carousel')).digest('hex'),value,problems:[],approved:false,published:false};let calls=0,lastMessages=[];
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}let body='';req.on('data',c=>body+=c);req.on('end',()=>{lastMessages=JSON.parse(body).messages;calls++;res.end(JSON.stringify({done_reason:'stop',message:{content:JSON.stringify(value)}}))})});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{
  const options={endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,target:'carousel',resumeCheckpoint:checkpoint},saved=[];
  const result=await generateLocalDraft(context,'test-local',{...options,requireHeadlineRevision:true,revisionNotes:'Уточнить профессиональный механизм',onCheckpoint:async c=>saved.push(c)});
  assert.equal(calls,1);assert.equal(lastMessages[1].role,'system');assert.match(lastMessages[1].content,/Уточнить профессиональный механизм/);assert.match(lastMessages.at(-1).content,/EDITORIAL_REVIEW_REQUIRED/);assert.equal(saved[0].round,3);assert.equal(result.readiness.content,'BLOCKED');assert.ok(result.readiness.problems.includes('EDITORIAL_HEADLINES_UNCHANGED'));assert.equal(result.readiness.approved,false);
  await assert.rejects(generateLocalDraft(context,'test-local',{...options,resumeCheckpoint:{...checkpoint,contextSha256:'0'.repeat(64)}}),/checkpoint/i);
  await assert.rejects(generateLocalDraft(context,'test-local',{...options,resumeCheckpoint:{...checkpoint,round:3}}),/checkpoint/i);assert.equal(calls,1);
  const bodyOnly=await generateLocalDraft(context,'test-local',{...options,revisionNotes:'Уточнить только основной текст'});assert.equal(bodyOnly.readiness.content,'AUTHOR_REVIEW_REQUIRED');
  await generateLocalDraft(context,'test-local',{...options,revisionNotes:'Переработать историю по отзыву',editorialRewrite:true});assert.ok(!lastMessages.at(-1).content.includes('\"ownDraft\":'));assert.match(lastMessages.at(-1).content,/EDITORIAL_REVIEW_REQUIRED/);
 }finally{server.closeAllConnections();await new Promise(done=>server.close(done))}
});
async function fixture(){
 const cache=await mkdtemp(join(tmpdir(),'persona-ref-')),dir=join(cache,'catalogs',FOLDERS[1]),thumbs=join(dir,'thumbnails');
 await mkdir(thumbs,{recursive:true});const assets=[];
 for(let i=1;i<=3;i++){
  const sha256=String(i).repeat(64),thumbnail=sha256.slice(0,24)+'-image-0.jpg';
  await writeFile(join(thumbs,thumbnail),Buffer.alloc(300,i));
  assets.push({sha256,kind:'image',availability:'local',frames:[{thumbnail,timeSec:0}]});
 }
 await writeFile(join(dir,'persona-assets-v1.json'),JSON.stringify({kind:'persona-local-library-v1',assets}));
 return {cache,dir,thumbs,assets};
}
test('reference frame checkpoints resume and return observed, unconfirmed evidence only',async()=>{
 const {cache,thumbs,assets}=await fixture();
 try{
  let calls=0;
  const opts={cache,model:'vision',log:()=>{},describe:async()=>{calls++;return opinion}};
  const a=await indexReferences({...opts,limit:1});
  assert.deepEqual([a.analyzed,a.remaining],[1,2]);
  const b=await indexReferences(opts);
  assert.deepEqual([b.analyzed,b.reused,calls],[2,1,3]);
  const refs=await retrieveReferenceFrames({cache,query:'типографика'});
  assert.equal(refs.length,2);assert.equal(refs[0].preference,'unconfirmed');assert.equal(refs[0].features[0].dimension,'typography');
  assert.equal((await retrieveReferenceFrames({cache,query:'неизвестно'})).length,0);
  await writeFile(join(thumbs,assets[0].frames[0].thumbnail),Buffer.alloc(300,9));
  const after=await retrieveReferenceFrames({cache,query:'типографика'});
  assert.ok(after.every(r=>r.assetSha256!==assets[0].sha256));
 }finally{await rm(cache,{recursive:true,force:true})}
});
test('failed reference does not block remaining queue forever',async()=>{
 const {cache,dir}=await fixture();
 try{
  let calls=0;
  const opts={cache,model:'vision',limit:1,log:()=>{},describe:async bytes=>{calls++;if(bytes[0]===1)throw Error('fixture failure');return opinion}};
  assert.equal((await indexReferences(opts)).errors.length,1);
  assert.equal((await indexReferences(opts)).errors.length,1);
  const third=await indexReferences(opts);assert.equal(third.blocked,1);assert.equal(third.analyzed,1);assert.equal(calls,3);
  assert.equal(JSON.parse(await readFile(join(dir,'reference-evidence-v1.json'),'utf8')).rows.length,1);
 }finally{await rm(cache,{recursive:true,force:true})}
});
test('uncertain or fabricated dimensions cannot silently become approved facts',()=>{
 assert.throws(()=>validateFrameFeatures({...opinion,features:[{...feature,dimension:'music'}]}));
 assert.throws(()=>validateFrameFeatures({...opinion,features:[feature,feature]}));
 assert.equal(validateFrameFeatures({...opinion,features:[{...feature,status:'uncertain'}]}).features[0].status,'uncertain');
});

test('reference inference can opt into the verified local server without credentials or redirects',async()=>{
 const options=referenceProviderOptions({PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435',PERSONA_REFERENCE_OLLAMA_CONTEXT:'65536',PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS:'1800000',PERSONA_REFERENCE_OLLAMA_KEEP_ALIVE:'30m'});
 let seen;
 const result=await describeReferenceFrame(Buffer.alloc(300,1),'qwen3.6:27b-q4_K_M',async(url,init)=>{seen={url,init};return {ok:true,json:async()=>({message:{content:JSON.stringify(opinion)}})}},options);
 assert.equal(result.features[0].status,'observed');assert.equal(seen.url,'http://127.0.0.1:11435/api/chat');
 assert.equal(seen.init.redirect,'error');assert.deepEqual(Object.keys(seen.init.headers),['Content-Type']);
 const body=JSON.parse(seen.init.body);assert.equal(body.options.num_ctx,65536);assert.equal(body.think,false);assert.equal(body.keep_alive,'30m');
 assert.equal(referenceProviderOptions({}),undefined,'default installations retain the existing provider/cache identity');
});
test('unsafe endpoints, cloud labels and unbounded local settings fail before any request',async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;throw Error('must not request')};
 for(const endpoint of ['https://api.openai.com','http://user:secret@127.0.0.1:11435','http://127.0.0.1:11435/private','http://127.0.0.1:11435/?key=secret'])
  await assert.rejects(describeReferenceFrame(Buffer.alloc(300,1),'vision',fetchImpl,{endpoint}));
 await assert.rejects(describeReferenceFrame(Buffer.alloc(300,1),'model:cloud',fetchImpl));
 for(const env of [{PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS:'0'},{PERSONA_REFERENCE_OLLAMA_CONTEXT:'999999'},{PERSONA_REFERENCE_OLLAMA_KEEP_ALIVE:'-1'}])
  assert.throws(()=>referenceProviderOptions(env));
 assert.equal(calls,0);
});
test('reference checkpoint identity changes with local endpoint/context and reuses the exact same profile',async()=>{
 const {cache,dir}=await fixture();
 try{
  const catalog=JSON.parse(await readFile(join(dir,'persona-assets-v1.json'),'utf8'));catalog.assets=catalog.assets.slice(0,1);await writeFile(join(dir,'persona-assets-v1.json'),JSON.stringify(catalog));
  let calls=0;const common={cache,model:'vision',log:()=>{},describe:async()=>{calls++;return opinion}};
  assert.equal((await indexReferences(common)).analyzed,1);
  const localInference=referenceProviderOptions({PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435',PERSONA_REFERENCE_OLLAMA_CONTEXT:'65536'});
  assert.equal((await indexReferences({...common,localInference})).analyzed,1,'a different backend must not reuse a legacy row with the same model label');
  const again=await indexReferences({...common,localInference});assert.equal(again.analyzed,0);assert.equal(again.reused,1);assert.equal(calls,2);
  const saved=JSON.parse(await readFile(join(dir,'reference-evidence-v1.json'),'utf8'));assert.equal(saved.rows.length,2);assert.ok(saved.rows.every(r=>r.preference==='unconfirmed'));
 }finally{await rm(cache,{recursive:true,force:true})}
});

test('damaged provider identity in failure checkpoints is retained and rejected before inference',async()=>{
 const {cache,dir,assets}=await fixture();
 try{
  const path=join(dir,'reference-evidence-v1.json');
  const raw=JSON.stringify({version:1,rows:[],failures:[{assetSha256:assets[0].sha256,timeSec:0,model:'vision',attempts:1,providerKey:'damaged'}]});
  await writeFile(path,raw);let calls=0;
  await assert.rejects(indexReferences({cache,model:'vision',describe:async()=>{calls++;return opinion},log:()=>{}}),/Invalid reference failure index/);
  assert.equal(calls,0);assert.equal(await readFile(path,'utf8'),raw);
 }finally{await rm(cache,{recursive:true,force:true})}
});

test('long local inference uses a bounded HTTP transport rather than the fetch five-minute headers limit',async()=>{
 let requestBody;
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'vision',size:1024}]}));return}const chunks=[];req.on('data',b=>chunks.push(b));req.on('end',()=>{requestBody=JSON.parse(Buffer.concat(chunks));res.end(JSON.stringify({message:{content:JSON.stringify(opinion)}}))})});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const original=globalThis.fetch;globalThis.fetch=async()=>{throw Error('default fetch headers limit must not govern the explicit slow local provider')};
 try{
  const result=await describeReferenceFrame(Buffer.alloc(300,1),'vision',undefined,{endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,contextLength:65536});
  assert.equal(result.features[0].status,'observed');assert.equal(requestBody.options.num_ctx,65536);
 }finally{globalThis.fetch=original;server.closeAllConnections();await new Promise(done=>server.close(done))}
});

test('native local transport enforces total deadline, response limit and no redirects',async()=>{
 let redirects=0;
 const server=createServer((req,res)=>{
  if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:['redirect','oversized','invalid-json','timeout'].map(name=>({name,size:1024}))}));return}
  if(req.url==='/redirected'){redirects++;res.end('{}');return}
  const chunks=[];req.on('data',b=>chunks.push(b));req.on('end',()=>{
   const {model}=JSON.parse(Buffer.concat(chunks));
   if(model==='redirect'){res.writeHead(302,{Location:'/redirected'});res.end();return}
   if(model==='oversized'){res.end('x'.repeat(2*1024*1024+1));return}
   if(model==='invalid-json'){res.end('not json');return}
   // The timeout case intentionally never sends headers or body.
  });
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const options={endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000};
 const call=model=>describeReferenceFrame(Buffer.alloc(300,1),model,undefined,options);
 try{
  await assert.rejects(call('redirect'),/HTTP 302/);assert.equal(redirects,0);
  await assert.rejects(call('oversized'),/too large/);
  await assert.rejects(call('invalid-json'),SyntaxError);
  await assert.rejects(call('timeout'),{name:'AbortError'});
 }finally{server.closeAllConnections();await new Promise(done=>server.close(done))}
});

test('local model guard requires cold headroom and exact warm context without evicting another model',()=>{
 const GiB=1024**3,model='qwen3.6:27b-q4_K_M',installed={models:[{name:model,size:17_420_420_832}]};
 const check=extra=>referenceMemoryGuard({installed,runtime:{models:[]},model,contextLength:65536,availableRamBytes:22*GiB,...extra});
 assert.equal(check().warm,false);
 assert.throws(()=>check({availableRamBytes:8*GiB}),/cold model/);
 assert.throws(()=>check({installed:{models:[]}}),/not installed/);
 assert.throws(()=>check({runtime:{models:[{name:'another-model',context_length:65536}]}}),/Different/);
 assert.throws(()=>check({runtime:{models:[{name:model,context_length:4096}]}}),/context/);
 assert.throws(()=>check({availableRamBytes:NaN}),/memory/);
 const runtime={models:[{name:model,context_length:65536}]};
 assert.equal(check({runtime,availableRamBytes:5*GiB}).warm,true);
 assert.throws(()=>check({runtime,availableRamBytes:3*GiB}),/warm model/);
});

test('resource refusal does not consume reference inference attempts or change the checkpoint',async()=>{
 const {cache,dir}=await fixture();
 try{
  let calls=0;
  await assert.rejects(indexReferences({cache,model:'vision',describe:async()=>{calls++;throw Object.assign(Error('Insufficient RAM'),{code:'LOCAL_REFERENCE_RESOURCE_BLOCKED'})},log:()=>{}}),/Insufficient RAM/);
  assert.equal(calls,1);await assert.rejects(readFile(join(dir,'reference-evidence-v1.json')),{code:'ENOENT'});
  assert.equal((await indexReferences({cache,model:'vision',limit:1,describe:async()=>opinion,log:()=>{}})).analyzed,1);
 }finally{await rm(cache,{recursive:true,force:true})}
});

test('autonomous source anchors are selected from actual bounded source fragments, never invented ellipses',()=>{
 const content='The composer wrote pieces for celesta and tuned percussion. The orchestra played a quiet melody.';
 const schema=localCarouselSchema({input:{autonomous:true},sources:[{url:'https://theasc.com/articles/source',content}],visualAssets:[]});
 const quotes=schema.properties.draft.properties.grounding.items.properties.quote.enum;
 assert.ok(quotes.length>1&&quotes.length<=120);for(const q of quotes){assert.ok(content.includes(q));assert.ok(q.split(' ').length<=5)}
});

test('revision diagnostics locate reproduced mixed glyphs and agreement without editing the draft',()=>{
 const value={draft:{caption:'Публичная подпись.',slides:[{headline:'Тайна',body:'Музыка Рapa Нui на андском лютне.'}]}},before=JSON.stringify(value);
 const d=localDraftRevisionDiagnostics(value);assert.ok(d.some(x=>x.invalidToken==='Рapa'&&x.field==='slides[0].body'));assert.ok(d.some(x=>x.invalidToken==='Нui'));assert.ok(d.some(x=>x.invalidToken==='на андском лютне'));assert.equal(JSON.stringify(value),before);
});


test('repairs only a mixed-script proper name whose complete Latin spelling exists in the supplied source',()=>{
 const value={draft:{caption:'Роль играет Кeanu Reeves. Сaмый сильный кадр.',slides:[{headline:'Другой кадр',body:'Неизвестный Kиану.'}]}};const before=JSON.stringify(value),result=repairSourceNameGlyphs(value,{sources:[{content:'Keanu Reeves plays the character.'}]});assert.equal(result.value.draft.caption,'Роль играет Keanu Reeves. Сaмый сильный кадр.');assert.equal(result.repairs.length,1);assert.equal(result.repairs[0].field,'caption');assert.equal(JSON.stringify(value),before);assert.equal(repairSourceNameGlyphs(value,{sources:[]}).repairs.length,0);assert.equal(result.value.draft.slides[0].body,value.draft.slides[0].body,'Never guess transliteration or edit unsupported words');
});

test('configured direct inference uses the same exclusive slot as a checked Hermes task',async()=>{
 const {withLocalInferenceSlot,boundedLocalRequest}=await import('./persona-reference-intelligence.mjs');const {createServer}=await import('node:http');const dir=await mkdtemp(join(tmpdir(),'inference-slot-')),path=join(dir,'ollama.lock');let calls=0;
 const server=createServer((req,res)=>{calls++;res.end('{"ok":true}')});await new Promise(r=>server.listen(0,'127.0.0.1',r));const old=process.env.PERSONA_LOCAL_INFERENCE_LOCK;process.env.PERSONA_LOCAL_INFERENCE_LOCK=path;
 try{await withLocalInferenceSlot(async()=>{await assert.rejects(boundedLocalRequest('http://127.0.0.1:'+server.address().port+'/api/chat',{method:'POST',body:'{}'}),e=>e.code==='LOCAL_INFERENCE_BUSY');assert.equal(calls,0)});assert.equal((await boundedLocalRequest('http://127.0.0.1:'+server.address().port+'/api/chat',{method:'POST',body:'{}'})).ok,true);assert.equal(calls,1);await assert.rejects(withLocalInferenceSlot(async()=>{throw Error('real task error')}),/real task error/);await withLocalInferenceSlot(async()=>{});
 }finally{if(old===undefined)delete process.env.PERSONA_LOCAL_INFERENCE_LOCK;else process.env.PERSONA_LOCAL_INFERENCE_LOCK=old;server.closeAllConnections();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true})}
});

test('autonomous writer may retain a structurally valid first draft before its separate source-editor stage',async()=>{
 const context={sources:[{url:'https://source.test/a'}],visualAssets:[1,2,3,4,5].map(i=>({id:'fridge-'+i}))};const value={summary:'Source-grounded draft',findings:[],nextActions:[],draft:{title:'Музыка в кино',angle:'Техника',caption:'Проверяемый черновик',musicProposal:'Авторская запись; права требуют проверки',slides:[1,2,3,4,5].map(i=>({headline:'Факт '+i,body:'Законченная мысль.',sourceUrls:['https://source.test/a'],assetId:'fridge-'+i}))}};let calls=0;
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}req.resume();req.on('end',()=>{calls++;res.end(JSON.stringify({done_reason:'stop',message:{content:JSON.stringify(value)}}))})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const result=await generateLocalDraft(JSON.stringify(context),'test-local',{endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,target:'carousel',skipValidRewrite:true});assert.equal(calls,1);assert.equal(result.readiness.content,'AUTHOR_REVIEW_REQUIRED');assert.equal(result.readiness.approved,false);assert.equal(result.readiness.attempts.length,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
});

test('director brief context and completeness cannot be mistaken for a generic report',()=>{
 assert.doesNotThrow(()=>isolateLocalDraftContext(JSON.stringify({task:'Original director assignment',input:{}}),'director-brief'));
 assert.ok(localDraftProblems({draft:{}},'director-brief').includes('DIRECTOR_IDEA_MISSING'));
});

test('real local transport sends source image bytes and refuses malformed data before inference',async()=>{
 let seen,calls=0;const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}let b='';req.on('data',x=>b+=x);req.on('end',()=>{calls++;seen=JSON.parse(b);res.end(JSON.stringify({message:{content:JSON.stringify({summary:'Choice',findings:[],nextActions:[],draft:{selections:{}}})}}))})});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const opts={target:'source-check',endpoint:'http://127.0.0.1:'+server.address().port,timeoutMs:1000,sourceImages:['/9j/AA=='],responseSchema:{type:'object'}};
 await generateLocalDraft(JSON.stringify({task:'Match visible images'}),'test-local',opts);assert.deepEqual(seen.messages.at(-1).images,opts.sourceImages);assert.doesNotMatch(seen.messages[0].content,/Пиши body как/);assert.equal(calls,1);
 await assert.rejects(generateLocalDraft(JSON.stringify({task:'Match'}),'test-local',{...opts,sourceImages:['not-an-image']}),/image/i);assert.equal(calls,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
});
