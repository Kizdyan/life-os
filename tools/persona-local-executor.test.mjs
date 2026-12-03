import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {executeLocalTest,validateExecution,preflightProductionReview,finishAutonomousCarouselExport,runLocalProcess} from './persona-local-executor.mjs';
const task=(id,file,status='READY')=>({id,status,dependsOn:[],priority:'P0',kind:'engineering',title:id,acceptance:'Node test PASS',execution:{type:'node-test',file}});

test('invalid local replies are preserved before validation and correction remains bounded',async()=>{
 const root=await mkdtemp(join(tmpdir(),'local-raw-')),keys=['PERSONA_NIGHT_CONTEXT_DIR','PERSONA_YANDEX_CACHE_DIR','PERSONA_CAROUSEL_VISION_MODEL','PERSONA_REFERENCE_OLLAMA_ENDPOINT','PERSONA_REFERENCE_OLLAMA_CONTEXT','PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS'],prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 let calls=0;
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}const chunks=[];req.on('data',b=>chunks.push(b));req.on('end',()=>{const body=JSON.parse(Buffer.concat(chunks));assert.equal(body.format.type,'object');assert.equal(body.format.properties.draft.properties.slides.minItems,5);assert.equal(body.format.properties.nextActions.type,'array');calls++;res.end(JSON.stringify({done_reason:'stop',message:{content:'malformed reply '+calls}}))})});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{
  await mkdir(join(root,'contexts'));await writeFile(join(root,'contexts/carousel.json'),JSON.stringify({task:'Produce',sources:[],visualAssets:[]}));
  Object.assign(process.env,{PERSONA_NIGHT_CONTEXT_DIR:join(root,'contexts'),PERSONA_YANDEX_CACHE_DIR:root,PERSONA_CAROUSEL_VISION_MODEL:'test-local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:'+server.address().port,PERSONA_REFERENCE_OLLAMA_CONTEXT:'1024',PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS:'1000'});
  const input=join(root,'board.json');await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[{...task('RAW','unused'),kind:'production',execution:{type:'local-draft',target:'carousel'}}]}));
  await assert.rejects(executeLocalTest({input,id:'RAW',output:join(root,'out'),expectedRevision:0,timeoutMs:1000}),/Invalid local draft result/);
  assert.equal(calls,2);
  for(const n of [1,2]){const raw=JSON.parse(await readFile(join(root,'out',`response-${n}.json`),'utf8'));assert.equal(raw.response.message.content,'malformed reply '+n);assert.equal(raw.approved,false)}
  assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'BLOCKED','controlled failures save a terminal state and never masquerade as live work');
  await assert.rejects(readFile(join(root,'out/draft.json')),{code:'ENOENT'});
 }finally{for(const k of keys)if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];server.closeAllConnections();await new Promise(done=>server.close(done));await rm(root,{recursive:true,force:true})}
});
test('saved incomplete carousel blocks the task while preserving technical completion and artifacts',async()=>{
 const root=await mkdtemp(join(tmpdir(),'local-draft-')),keys=['PERSONA_NIGHT_CONTEXT_DIR','PERSONA_YANDEX_CACHE_DIR','PERSONA_CAROUSEL_VISION_MODEL','PERSONA_REFERENCE_OLLAMA_ENDPOINT','PERSONA_REFERENCE_OLLAMA_CONTEXT','PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS'],prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 const server=createServer((req,res)=>{if(req.method==='GET'){res.end(JSON.stringify(req.url==='/api/ps'?{models:[]}:{models:[{name:'test-local',size:1024}]}));return}req.resume();req.on('end',()=>res.end(JSON.stringify({done_reason:'stop',message:{content:JSON.stringify({summary:'Недостаточно данных',findings:[],nextActions:[],draft:{slides:[]}})}})))});
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 try{
  await mkdir(join(root,'contexts'));await writeFile(join(root,'contexts/carousel.json'),JSON.stringify({task:'Produce',sources:[],visualAssets:[]}));
  Object.assign(process.env,{PERSONA_NIGHT_CONTEXT_DIR:join(root,'contexts'),PERSONA_YANDEX_CACHE_DIR:root,PERSONA_CAROUSEL_VISION_MODEL:'test-local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:'+server.address().port,PERSONA_REFERENCE_OLLAMA_CONTEXT:'1024',PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS:'1000'});
  const input=join(root,'board.json');await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[{...task('CAROUSEL','unused'),kind:'production',execution:{type:'local-draft',target:'carousel'}}]}));
  const result=await executeLocalTest({input,id:'CAROUSEL',output:join(root,'out'),expectedRevision:0,timeoutMs:1000});
  assert.equal(result.technicalStatus,'COMPLETED');assert.equal(result.contentStatus,'BLOCKED');assert.equal(result.status,'BLOCKED');assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'BLOCKED');assert.equal(JSON.parse(await readFile(join(root,'out/draft.json'),'utf8')).approved,false);
 }finally{for(const k of keys)if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];server.closeAllConnections();await new Promise(done=>server.close(done));await rm(root,{recursive:true,force:true})}
});
test('executor refuses arbitrary shell and unapproved scripts',()=>{
 assert.equal(validateExecution({kind:'production',execution:{type:'reference-index'}}),'reference-index');
 assert.equal(validateExecution({kind:'production',execution:{type:'local-draft',target:'persona-audit'}}),'local-draft');
 assert.throws(()=>validateExecution({kind:'production',execution:{type:'local-draft',target:'../../secret'}}),/allowlisted/);
 assert.throws(()=>validateExecution({kind:'review',execution:{type:'reference-index'}}),/allowlisted/,'same model analysis is not independent review');
 assert.throws(()=>validateExecution({kind:'production',execution:{type:'reference-index',cache:'arbitrary'}}),/allowlisted/);
 assert.throws(()=>validateExecution(task('X','../../etc/passwd')),/allowlisted/);
 assert.throws(()=>validateExecution({...task('X','tools/persona-evidence.test.mjs'),execution:{type:'shell',file:'tools/persona-evidence.test.mjs'}}),/allowlisted/);
});
test('local executor runs real test, records evidence and DONE',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-executor-'));
 try{
  const input=join(dir,'board.json'),output=join(dir,'run');
  await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('EVIDENCE','tools/persona-evidence.test.mjs')]}));
  const result=await executeLocalTest({input,id:'EVIDENCE',output,expectedRevision:0});
  assert.equal(result.status,'PASS',result.stderr);
  const board=JSON.parse(await readFile(input,'utf8'));
  assert.equal(board.tasks[0].status,'DONE');
  assert.equal(board.revision,2);
  assert.equal(board.history.at(-1).evidenceVerification.kind,'LOCAL_FILE_HASH');
  assert.equal(JSON.parse(await readFile(join(output,'execution.json'),'utf8')).status,'PASS');
  await assert.rejects(executeLocalTest({input,id:'EVIDENCE',output:join(dir,'again'),expectedRevision:2}),/READY/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('executor refuses stale revisions and blocked tasks without side effects',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-executor-reject-'));
 try{
  const input=join(dir,'board.json');
  await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('X','tools/persona-evidence.test.mjs','BLOCKED')]}));
  await assert.rejects(executeLocalTest({input,id:'X',output:join(dir,'out'),expectedRevision:0}),/READY/);
  await assert.rejects(executeLocalTest({input,id:'X',output:join(dir,'out2'),expectedRevision:1}),/Revision/);
  assert.equal(JSON.parse(await readFile(input,'utf8')).revision,0);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('production preflight verifies local Worker and handoff before inference',async()=>{
 let calls=0;const mock=async(url,options)=>{calls++;if(url.endsWith('/health'))return {ok:true,json:async()=>({service:'persona-media-worker',token:'local-test-token'})};assert.equal(options.headers['X-Persona-Worker-Token'],'local-test-token');return {ok:true,json:async()=>({version:1,status:'READ_ONLY',capabilities:{producerReceipts:true},items:[]})}};
 assert.equal((await preflightProductionReview('http://127.0.0.1:3000',mock)).status,'PASS');assert.equal(calls,2);
 await assert.rejects(preflightProductionReview('https://remote.invalid',mock),/Local Persona/);assert.equal(calls,2);
 await assert.rejects(preflightProductionReview('http://127.0.0.1:3000',async url=>url.endsWith('/health')?{ok:true,json:async()=>({service:'persona-media-worker',token:'local-test-token'})}:{ok:true,json:async()=>({version:1,status:'NOT_CONFIGURED',items:[]})}),/not configured/);
});


test('real-PNG criticism returns to existing editor once, preserves the original and never grants approval',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'critic-editor-loop-'));const original=join(dir,'11111111-1111-4111-8111-111111111111-TASK');await mkdir(original);let exports=0,edits=0;const packet={status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value:{draft:{publicationDate:'2026-11-30',slides:[]}},approved:false,published:false};await writeFile(join(original,'draft.json'),JSON.stringify(packet));
 try{const run=()=>finishAutonomousCarouselExport({directory:original,env:{},publicationDate:'2026-11-30',taskId:'TASK',exporter:async active=>{exports++;await mkdir(join(active,'export'));await writeFile(join(active,'export/visual-review-summary.json'),JSON.stringify({status:'NEEDS_REVISION',slidesReviewed:5,approved:false,published:false}));for(let i=1;i<=5;i++)await writeFile(join(active,'export/visual-review-'+i+'.json'),JSON.stringify({scores:{imageRelevance:2},issues:[{dimension:'imageRelevance',severity:'major',observation:'Instrument mismatch',change:'Choose a relevant existing illustration'}]}))},produce:async opts=>{edits++;const f=JSON.parse(await readFile(opts.env.PERSONA_EDITORIAL_FEEDBACK_FILE,'utf8'));assert.ok(f.remarks.some(r=>r.includes('Instrument mismatch')));assert.equal(f.scope,'production-correction');assert.deepEqual(f.plan.issues.map(i=>i.index),[0,1,2,3,4]);assert.ok(f.plan.issues.every(i=>i.action==='image-search'));assert.equal(opts.env.PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR,original);await opts.onEvidence('writer-checkpoint',{directory:original});return packet.value}});
 const result=await run();assert.equal(exports,2);assert.equal(edits,1);assert.equal(result.status,'NEEDS_REVISION');assert.notEqual(result.productionExport,join(original,'export'));assert.equal(result.approved,false);assert.equal(result.published,false);assert.deepEqual(JSON.parse(await readFile(join(original,'draft.json'),'utf8')),packet);assert.equal(JSON.parse(await readFile(join(original,'production-result.json'),'utf8')).status,'NEEDS_REVISION');
 }finally{await rm(dir,{recursive:true,force:true})}
});


test('completed real-PNG review needs no corrective model call; incomplete review fails closed',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'critic-review-done-'));let edits=0;
 try{const exporter=async active=>{await mkdir(join(active,'export'));await writeFile(join(active,'export/visual-review-summary.json'),JSON.stringify({status:'AUTHOR_REVIEW_REQUIRED',slidesReviewed:5,approved:false,published:false}))};const result=await finishAutonomousCarouselExport({directory:dir,taskId:'TASK',publicationDate:'2026-11-30',exporter,produce:async()=>{edits++;throw Error('Must not repeat completed production')}});assert.equal(edits,0);assert.equal(result.status,'AUTHOR_REVIEW_REQUIRED');assert.equal(result.correctionAttempts,0);
 const invalid=join(dir,'invalid');await mkdir(invalid);await assert.rejects(finishAutonomousCarouselExport({directory:invalid,exporter:async active=>{await mkdir(join(active,'export'));await writeFile(join(active,'export/visual-review-summary.json'),JSON.stringify({status:'AUTHOR_REVIEW_REQUIRED',slidesReviewed:4,approved:false,published:false}))}}),/Incomplete/);
 }finally{await rm(dir,{recursive:true,force:true})}
});


test('local child execution leaves heartbeat alive and bounds timeout and output',async()=>{
 let ticks=0;const timer=setInterval(()=>ticks++,10);try{const result=await runLocalProcess(process.execPath,['-e','setTimeout(()=>console.log("done"),180)'],{timeout:2000,maxBuffer:1024});assert.equal(result.status,0);assert.match(result.stdout,/done/);assert.ok(ticks>=3,'child must not block the main event loop');const slow=await runLocalProcess(process.execPath,['-e','setInterval(()=>{},1000)'],{timeout:100,maxBuffer:1024});assert.equal(slow.error.code,'ETIMEDOUT');const large=await runLocalProcess(process.execPath,['-e','console.log("x".repeat(10000))'],{timeout:2000,maxBuffer:100});assert.equal(large.error.code,'ENOBUFS');assert.ok(large.stdout.length<=100)}finally{clearInterval(timer)}
});


test('autonomous final PASS is withheld until export; renderer failure preserves writer receipt and blocks the task',async()=>{
 const root=await mkdtemp(join(tmpdir(),'production-final-proof-')),keys=['PERSONA_NIGHT_CONTEXT_DIR','PERSONA_YANDEX_CACHE_DIR','PERSONA_CAROUSEL_VISION_MODEL','PERSONA_REFERENCE_OLLAMA_ENDPOINT','PERSONA_REFERENCE_OLLAMA_CONTEXT','PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS','PERSONA_PUBLICATION_PREVIEW_URL','PERSONA_PLAYWRIGHT_MODULE','CHROME_PATH'],prior=Object.fromEntries(keys.map(k=>[k,process.env[k]]));const server=createServer((req,res)=>res.end(JSON.stringify(req.url.endsWith('/health')?{service:'persona-media-worker',token:'test-only'}:{version:1,status:'READ_ONLY',capabilities:{producerReceipts:true},items:[]})));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await mkdir(join(root,'contexts'));await writeFile(join(root,'contexts/carousel.json'),JSON.stringify({workflow:'autonomous-production',publicationDate:'2026-11-30'}));Object.assign(process.env,{PERSONA_NIGHT_CONTEXT_DIR:join(root,'contexts'),PERSONA_YANDEX_CACHE_DIR:root,PERSONA_CAROUSEL_VISION_MODEL:'test-local',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:'+server.address().port,PERSONA_REFERENCE_OLLAMA_CONTEXT:'1024',PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS:'1000',PERSONA_PUBLICATION_PREVIEW_URL:'http://127.0.0.1:'+server.address().port,PERSONA_PLAYWRIGHT_MODULE:'unit-test-only',CHROME_PATH:'unit-test-only'});
 for(const fails of [false,true]){const input=join(root,'board-'+fails+'.json'),output=join(root,'out-'+fails);await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[{...task('PROD','unused'),kind:'production',execution:{type:'local-draft',target:'carousel'}}]}));const operation=()=>executeLocalTest({input,id:'PROD',output,expectedRevision:0,timeoutMs:1000,produceDraft:async()=>({draft:{publicationDate:'2026-11-30'},readiness:{content:'AUTHOR_REVIEW_REQUIRED'}}),productionExport:async()=>{await assert.rejects(readFile(join(output,'execution.json')),{code:'ENOENT'});const receipt=JSON.parse(await readFile(join(output,'producer-receipt.json'),'utf8'));assert.equal(receipt.status,'READY_FOR_RENDER');if(fails)throw Error('Test renderer failed');return {status:'AUTHOR_REVIEW_REQUIRED',productionExport:join(output,'export')}}});if(fails)await assert.rejects(operation(),/Test renderer failed/);else assert.equal((await operation()).status,'PASS');assert.equal(JSON.parse(await readFile(join(output,'execution.json'),'utf8')).status,fails?'FAIL':'PASS');assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,fails?'BLOCKED':'DONE');assert.equal(JSON.parse(await readFile(join(output,'draft.json'),'utf8')).approved,false)}
 }finally{for(const k of keys)if(prior[k]===undefined)delete process.env[k];else process.env[k]=prior[k];await new Promise(r=>server.close(r));await rm(root,{recursive:true,force:true})}
});

test('native Hermes adapter uses a hard child deadline, restricted environment and installed paths',async()=>{
 const {runCheckedHermesTask}=await import('./persona-local-executor.mjs'),dir=await mkdtemp(join(tmpdir(),'checked-hermes-'));const input=join(dir,'source.json');await writeFile(input,'{"error":"Real saved production failure"}');let seen;
 try{const env={PERSONA_HERMES_PYTHON:'C:/installed/python.exe',PERSONA_HERMES_SOURCE:'C:/installed/hermes',PERSONA_CAROUSEL_VISION_MODEL:'qwen3.6:27b-q4_K_M',OPENAI_API_KEY:'must-not-leak'};const result=await runCheckedHermesTask({inputFile:input,directory:join(dir,'job'),prompt:'Read the actual input and save the bounded technical diagnosis.',inspectTools:true,env,run:async(file,args,options)=>{seen={file,args,options};return {status:0,stdout:JSON.stringify({status:'TOOLS_INSPECTED',tools:['read_job_input','save_job_result'],modelCalls:0}),stderr:''}}});assert.equal(result.status,'TOOLS_INSPECTED');assert.equal(seen.options.timeout,90000);assert.equal(seen.options.env.OPENAI_API_KEY,undefined);assert.equal(seen.options.env.HERMES_DISABLE_LAZY_INSTALLS,'1');assert.equal(seen.options.env.HERMES_SAFE_MODE,'1');assert.ok(seen.args.includes('--inspect-tools'));assert.match(await readFile(join(dir,'job/profile/config.yaml'),'utf8'),/tool_search:[\s\S]*enabled: off/);assert.equal(seen.file,env.PERSONA_HERMES_PYTHON);assert.equal(JSON.parse(await readFile(join(dir,'job/job.json'),'utf8')).reasoning,'none');
 }finally{await rm(dir,{recursive:true,force:true})}
});



test('checked Hermes task stays in existing executor, preserves report and never enters video/carousel export',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'hermes-queue-')),context=join(dir,'contexts'),input=join(dir,'board.json');await mkdir(context);await writeFile(join(context,'hermes.json'),JSON.stringify({inputFile:join(dir,'actual-error.json'),prompt:'Read the actual error and save a bounded diagnosis.',reasoning:'none'}));await writeFile(join(dir,'actual-error.json'),'{"error":"Actual source fetch failed"}');await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[{...task('HERMES','unused'),kind:'production',execution:{type:'hermes-checked'}}]}));const keys=['PERSONA_HERMES_CHECKED_ENABLED','PERSONA_NIGHT_CONTEXT_DIR'],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));Object.assign(process.env,{PERSONA_HERMES_CHECKED_ENABLED:'1',PERSONA_NIGHT_CONTEXT_DIR:context});let calls=0;
 try{const result=await executeLocalTest({input,id:'HERMES',output:join(dir,'out'),expectedRevision:0,timeoutMs:900000,hermesRunner:async options=>{calls++;assert.equal(options.budgetSeconds,900);return {status:'SAVED_FOR_REVIEW',approved:false,published:false}}});assert.equal(calls,1);assert.equal(result.kind,'LOCAL_HERMES_REPORT');assert.equal(result.status,'PASS');assert.equal(result.qualityApproved,false);assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'DONE');
 }finally{for(const k of keys)if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];await rm(dir,{recursive:true,force:true})}
});

test('checked local task delegates assignment to existing Capacity router using measured identity only',async()=>{
 const {routeCheckedHermesTask}=await import('./persona-local-executor.mjs'),dir=await mkdtemp(join(tmpdir(),'capacity-delegate-')),evidence=join(dir,'measured.json'),module=join(dir,'router.mjs');await writeFile(module,'export function routeAgentTask(task,agents){return {status:"assigned",agentId:agents[0].id,provider:"local"}}');const id='local:qwen3.6:27b-q4_K_M';await writeFile(evidence,JSON.stringify({modelDigest:'a'.repeat(64),profile:{id,provider:'local',capabilities:{'custom:persona-publication-policy':3},tools:['ollama'],allowedDataClasses:['public','internal'],relativeCost:0}}));
 try{const env={PERSONA_AI_CAPACITY_ROUTER_MODULE:(await import('node:url')).pathToFileURL(module).href,PERSONA_AI_CAPACITY_EVIDENCE_FILE:evidence,PERSONA_CAROUSEL_VISION_MODEL:'qwen3.6:27b-q4_K_M'};const r=await routeCheckedHermesTask(env,{runtimeIdentity:async()=>({models:[{name:env.PERSONA_CAROUSEL_VISION_MODEL,digest:'a'.repeat(64)}]})});assert.equal(r.selection.agentId,id);assert.deepEqual(r.task.requiredCapabilities,['custom:persona-publication-policy']);assert.equal(r.task.risk,'auto_report');assert.equal(r.qualificationOnly,true);await assert.rejects(routeCheckedHermesTask(env,{runtimeIdentity:async()=>({models:[{name:env.PERSONA_CAROUSEL_VISION_MODEL,digest:'b'.repeat(64)}]})}),/identity/);const measured=JSON.parse(await readFile(evidence,'utf8'));measured.profile.capabilities={};await writeFile(evidence,JSON.stringify(measured));await assert.rejects(routeCheckedHermesTask(env,{runtimeIdentity:async()=>({models:[{name:env.PERSONA_CAROUSEL_VISION_MODEL,digest:'a'.repeat(64)}]})}),/identity/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('Hermes admission cannot probe a different endpoint or context than its fixed SDK runtime',async()=>{
 const {runCheckedHermesTask}=await import('./persona-local-executor.mjs');for(const settings of [{PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11434',PERSONA_REFERENCE_OLLAMA_CONTEXT:'65536'},{PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435',PERSONA_REFERENCE_OLLAMA_CONTEXT:'4096'}])await assert.rejects(runCheckedHermesTask({inputFile:'not-read',directory:'not-created',prompt:'Read the actual input and save the bounded technical diagnosis.',env:{PERSONA_HERMES_PYTHON:'installed',PERSONA_HERMES_SOURCE:'installed',PERSONA_CAROUSEL_VISION_MODEL:'qwen3.6:27b-q4_K_M',...settings}}),/same runtime/);
});

test('canonical Hermes write can settle after interruption before its final tool acknowledgement',async()=>{
 const {verifyCheckedHermesResult}=await import('./persona-local-executor.mjs'),{createHash}=await import('node:crypto'),dir=await mkdtemp(join(tmpdir(),'hermes-write-recover-'));const text='Verified local report from the actual source input. '.repeat(3),digest=createHash('sha256').update(text).digest('hex'),inputSha='a'.repeat(64);
 try{await writeFile(join(dir,'result.md'),text);await writeFile(join(dir,'result-evidence.json'),JSON.stringify({inputSha256:inputSha,sha256:digest,approved:false,published:false}));await writeFile(join(dir,'tool-events.jsonl'),JSON.stringify({tool:'read_job_input',sha256:inputSha})+'\n'+JSON.stringify({tool:'save_job_result_started',sha256:digest})+'\n');const result=await verifyCheckedHermesResult(dir,inputSha);assert.equal(result.status,'SAVED_FOR_REVIEW');assert.equal(result.recoveredWrite,true);await assert.rejects(verifyCheckedHermesResult(dir,'b'.repeat(64)),/evidence/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('completed checked Hermes work resumes without requiring the model or repeating its SDK',async()=>{
 const {runCheckedHermesTask}=await import('./persona-local-executor.mjs'),{createHash}=await import('node:crypto'),dir=await mkdtemp(join(tmpdir(),'hermes-offline-reuse-')),jobDir=join(dir,'saved'),inputFile=join(dir,'source.json');await mkdir(jobDir);const bytes=Buffer.from('{"evidence":"actual source transport receipt"}'),digest=raw=>createHash('sha256').update(raw).digest('hex'),inputSha=digest(bytes),prompt='Read the saved source evidence and preserve a bounded technical report.',text='The recorded source fetch succeeded; that does not prove that the carousel completed or that its images match the source. Author approval remains required.';
 await writeFile(inputFile,bytes);await writeFile(join(jobDir,'input.json'),bytes);await writeFile(join(jobDir,'job.json'),JSON.stringify({version:1,model:'qwen3.6:27b-q4_K_M',endpoint:'http://127.0.0.1:11435/v1',inputSha256:inputSha,budgetSeconds:900,reasoning:'none',prompt}));await writeFile(join(jobDir,'result.md'),text);await writeFile(join(jobDir,'result-evidence.json'),JSON.stringify({sha256:digest(text),inputSha256:inputSha,approved:false,published:false}));await writeFile(join(jobDir,'tool-events.jsonl'),JSON.stringify({tool:'read_job_input',sha256:inputSha})+'\n'+JSON.stringify({tool:'save_job_result',sha256:digest(text)})+'\n');
 const env={PERSONA_HERMES_PYTHON:'installed-python',PERSONA_HERMES_SOURCE:'installed-sdk',PERSONA_CAROUSEL_VISION_MODEL:'qwen3.6:27b-q4_K_M',PERSONA_REFERENCE_OLLAMA_ENDPOINT:'http://127.0.0.1:11435',PERSONA_REFERENCE_OLLAMA_CONTEXT:'65536',PERSONA_REFERENCE_OLLAMA_TIMEOUT_MS:'1800000',PERSONA_EDITORIAL_HANDOFF_DIR:dir,PERSONA_LOCAL_INFERENCE_LOCK:join(dir,'inference.lock')};
 try{const result=await runCheckedHermesTask({inputFile,directory:jobDir,prompt,env,probe:async()=>{throw Error('Completed work must not probe or require a running model')},run:async()=>{throw Error('SDK must not run again')}});assert.equal(result.reused,true);assert.equal(result.modelCalls,0);assert.equal(result.status,'SAVED_FOR_REVIEW');await writeFile(join(jobDir,'result.md'),text+' tampered');await assert.rejects(runCheckedHermesTask({inputFile,directory:jobDir,prompt,env,probe:async()=>{throw Error('No probe on corrupt saved work')}}),/evidence/)}finally{await rm(dir,{recursive:true,force:true})}
});
