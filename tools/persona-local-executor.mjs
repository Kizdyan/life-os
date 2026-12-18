#!/usr/bin/env node
/**
 * Explicit local executor for allowlisted tests, reference indexing and production.
 * Autonomous research reads only free allowlisted editorial hosts.
 * No arbitrary shell commands, paid fallback, merge or publishing.
 */
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,basename,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {validateTaskBoard} from './persona-task-dispatcher.mjs';
import {updateBoard} from './persona-task-journal.mjs';
import {indexReferences,referenceProviderOptions,generateLocalDraft,withLocalInferenceSlot,probeReferenceHeadroom} from './persona-reference-intelligence.mjs';
import {lockProductionSchedule} from './persona_orchestrator.mjs';
import {unlink} from 'node:fs/promises';
import {imageOnlyCorrectionIndices,planVisualCorrections,evaluateVisualCorrections,verifyCreativeMemoryApplication} from './persona-carousel-visual-review.mjs';
import {generateAutonomousLocalCarousel} from './persona-carousel-research.mjs';
import {boundedLocalRequest} from './persona-reference-intelligence.mjs';

const root=resolve(import.meta.dirname,'..');
/** Existing Capacity OS owns selection. This adapter adds no capability ratings. */
export async function routeCheckedHermesTask(env=process.env,{runtimeIdentity=async()=>{const p=referenceProviderOptions(env);if(!p)throw Error('Explicit local runtime profile required');const r=await boundedLocalRequest(p.endpoint+'/api/tags',{method:'GET',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('Runtime identity unavailable');return r.json()}}={}){
 if(!env.PERSONA_AI_CAPACITY_ROUTER_MODULE?.startsWith('file:///')||!env.PERSONA_AI_CAPACITY_EVIDENCE_FILE)throw Error('Existing AI Capacity router and measured evidence required');
 const modulePath=fileURLToPath(env.PERSONA_AI_CAPACITY_ROUTER_MODULE),raw=await readFile(env.PERSONA_AI_CAPACITY_EVIDENCE_FILE);if(raw.length>64000)throw Error('Oversized Capacity evidence');const evidence=JSON.parse(raw),profile=evidence.profile,runtime=await runtimeIdentity(),identity=runtime.models?.find(m=>m.name===env.PERSONA_CAROUSEL_VISION_MODEL);
 if(!/^[a-f0-9]{64}$/.test(evidence.modelDigest??'')||evidence.modelDigest!==identity?.digest||profile?.id!=='local:'+env.PERSONA_CAROUSEL_VISION_MODEL||profile.provider!=='local'||!profile.tools?.includes('ollama')||!Number.isFinite(profile.capabilities?.['custom:persona-publication-policy'])||profile.capabilities['custom:persona-publication-policy']<3||profile.capabilities['custom:persona-publication-policy']>5)throw Error('Measured local capability identity unavailable');
 const {routeAgentTask}=await import(env.PERSONA_AI_CAPACITY_ROUTER_MODULE);if(typeof routeAgentTask!=='function')throw Error('Existing Capacity router unavailable');
 const task={id:'hermes-checked-file-qualification',projectId:'persona',dataClass:'internal',requiredCapabilities:['custom:persona-publication-policy'],requiredTools:['ollama'],risk:'auto_report'},selection=routeAgentTask(task,[{...profile,available:true}]);
 if(selection.status!=='assigned'||selection.agentId!==profile.id||selection.provider!=='local')throw Error('Existing Capacity router blocked checked task');
 return {task,selection,qualificationOnly:true,modelDigest:evidence.modelDigest,evidenceSha256:createHash('sha256').update(raw).digest('hex'),routerSha256:createHash('sha256').update(await readFile(modulePath)).digest('hex'),approved:false,published:false};
}
/** Bounded child execution that keeps the controller heartbeat responsive. */
export async function runLocalProcess(file,args,{timeout=120000,maxBuffer=4*1024*1024,...options}={}){
 if(!Number.isInteger(timeout)||timeout<1||timeout>4*3600000||!Number.isInteger(maxBuffer)||maxBuffer<1||maxBuffer>16*1024*1024)throw Error('Invalid child process limits');
 return new Promise(resolveResult=>{
  const child=spawn(file,args,{...options,shell:false,windowsHide:true,stdio:['ignore','pipe','pipe']}),out=[],err=[];let bytes=0,error=null,settled=false,timer,killTimer;
  const finish=(status,signal)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(killTimer);resolveResult({status,signal,error,stdout:Buffer.concat(out).toString('utf8'),stderr:Buffer.concat(err).toString('utf8')})};
  const stop=code=>{if(error)return;error=Object.assign(Error(code==='ETIMEDOUT'?'Child process deadline exceeded':'Child process output limit exceeded'),{code});if(process.platform==='win32'&&child.pid){const killer=spawn('taskkill.exe',['/pid',String(child.pid),'/T','/F'],{shell:false,windowsHide:true,stdio:'ignore'});killer.once('error',()=>child.kill());killer.once('close',code=>{if(code!==0)child.kill()})}else child.kill();killTimer=setTimeout(()=>{child.kill();finish(null,null)},2000)};
  const collect=(target,chunk)=>{const room=Math.max(0,maxBuffer-bytes);target.push(chunk.subarray(0,room));bytes+=Math.min(room,chunk.length);if(chunk.length>room)stop('ENOBUFS')};
  child.stdout.on('data',chunk=>collect(out,chunk));child.stderr.on('data',chunk=>collect(err,chunk));child.once('error',e=>{error=e;finish(null,null)});child.once('close',finish);timer=setTimeout(()=>stop('ETIMEDOUT'),timeout);
 });
}
export async function verifyCheckedHermesResult(directory,inputSha256){
 const dir=resolve(directory),hash=b=>createHash('sha256').update(b).digest('hex'),result=await readFile(join(dir,'result.md')),evidence=JSON.parse(await readFile(join(dir,'result-evidence.json'),'utf8')),events=(await readFile(join(dir,'tool-events.jsonl'),'utf8')).trim().split('\n').map(l=>JSON.parse(l));
 const readObserved=events.some(e=>e.tool==='read_job_input'&&e.sha256===inputSha256),saveObserved=events.some(e=>e.tool==='save_job_result'&&e.sha256===evidence.sha256),saveStarted=events.some(e=>e.tool==='save_job_result_started'&&e.sha256===evidence.sha256);
 if(hash(result)!==evidence.sha256||evidence.inputSha256!==inputSha256||evidence.approved!==false||evidence.published!==false||result.length<100||result.length>24000||!readObserved||!(saveObserved||saveStarted))throw Error('Hermes result or actual tool evidence missing');
 return {status:'SAVED_FOR_REVIEW',directory:dir,evidence,recoveredWrite:!saveObserved&&saveStarted,approved:false,published:false};
}
/** Adapter only: same process runner and production mutex, installed native SDK.
 * Tool qualification does not silently promote Hermes to an unrestricted agent. */
export async function runCheckedHermesTask({inputFile,directory,prompt,budgetSeconds=900,reasoning='none',maxOutputTokens=512,inspectTools=false,env=process.env,run=runLocalProcess,probe=probeReferenceHeadroom}={}){
 if(!env.PERSONA_HERMES_PYTHON||!env.PERSONA_HERMES_SOURCE||typeof prompt!=='string'||prompt.length<20||prompt.length>2000||!Number.isInteger(budgetSeconds)||budgetSeconds<60||budgetSeconds>1200||(!Number.isInteger(maxOutputTokens)||maxOutputTokens<512||maxOutputTokens>2048)||!['none','medium'].includes(reasoning)||env.PERSONA_CAROUSEL_VISION_MODEL!=='qwen3.6:27b-q4_K_M')throw Error('Explicit bounded installed Hermes profile required');
 const inferenceProfile=inspectTools?null:referenceProviderOptions(env);if(!inspectTools&&(inferenceProfile?.endpoint!=='http://127.0.0.1:11435'||inferenceProfile.contextLength!==65536))throw Error('Hermes admission must inspect the same runtime and 65536 context as its SDK');
 let productionLock,lockPath;
 if(!inspectTools){if(!env.PERSONA_EDITORIAL_HANDOFF_DIR||!env.PERSONA_LOCAL_INFERENCE_LOCK)throw Error('Shared production and inference slots required');lockPath=join(env.PERSONA_EDITORIAL_HANDOFF_DIR,'.night.lock');let owned=false;try{owned=JSON.parse(await readFile(lockPath,'utf8')).pid===process.pid}catch(error){if(error.code!=='ENOENT')throw error}if(!owned)productionLock=await lockProductionSchedule(lockPath)}
 try{
 const bytes=await readFile(inputFile);if(bytes.length<10||bytes.length>20000)throw Error('Invalid bounded Hermes input');const dir=resolve(directory),hash=b=>createHash('sha256').update(b).digest('hex');
 const job={version:1,model:env.PERSONA_CAROUSEL_VISION_MODEL,endpoint:'http://127.0.0.1:11435/v1',inputSha256:hash(bytes),budgetSeconds,reasoning,prompt,...(maxOutputTokens!==512?{maxOutputTokens}:{})};await mkdir(dir,{recursive:true});
 try{await writeFile(join(dir,'job.json'),JSON.stringify(job),{flag:'wx'});await writeFile(join(dir,'input.json'),bytes,{flag:'wx'})}catch(error){if(error.code!=='EEXIST')throw error;if(JSON.stringify(JSON.parse(await readFile(join(dir,'job.json'),'utf8')))!==JSON.stringify(job)||hash(await readFile(join(dir,'input.json')))!==job.inputSha256)throw Error('Hermes job checkpoint changed')}
 if(!inspectTools){try{return {...await verifyCheckedHermesResult(dir,job.inputSha256),reused:true,modelCalls:0}}catch(error){if(error.code!=='ENOENT')throw error}}
 const profile=join(dir,'profile');await mkdir(profile,{recursive:true});try{await writeFile(join(profile,'config.yaml'),'model:\n  default: qwen3.6:27b-q4_K_M\n  provider: custom\n  context_length: 65536\nplugins:\n  enabled: []\ntools:\n  tool_search:\n    enabled: off\nmemory:\n  memory_enabled: false\n  user_profile_enabled: false\nfallback_providers: []\nauth:\n  adopt_external_logins: false\ntelemetry:\n  shared_metrics:\n    enabled: false\n    send: false\n',{flag:'wx'})}catch(error){if(error.code!=='EEXIST')throw error}
 const childEnv=Object.fromEntries(['PATH','SystemRoot','SYSTEMROOT','WINDIR','COMSPEC','PATHEXT','USERPROFILE','LOCALAPPDATA','APPDATA','PROGRAMFILES','PROGRAMDATA','TEMP','TMP'].filter(k=>env[k]!==undefined).map(k=>[k,env[k]]));Object.assign(childEnv,{HERMES_HOME:profile,HERMES_DISABLE_LAZY_INSTALLS:'1',HERMES_SAFE_MODE:'1',HERMES_INSTALL_ROOT:env.PERSONA_HERMES_SOURCE,HF_HUB_OFFLINE:'1',HF_HUB_DISABLE_TELEMETRY:'1',DO_NOT_TRACK:'1',NO_PROXY:'127.0.0.1,localhost',HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9'});
 const execute=()=>run(env.PERSONA_HERMES_PYTHON,['-I','-B',join(root,'tools/persona_hermes_checked_task.py'),'--job-dir',dir,'--source',env.PERSONA_HERMES_SOURCE,...(inspectTools?['--inspect-tools']:[])],{cwd:dir,env:childEnv,timeout:inspectTools?90000:budgetSeconds*1000,maxBuffer:1024*1024});
 const admitted=async()=>{await probe(job.model,inferenceProfile);const assignment=await routeCheckedHermesTask(env);try{await writeFile(join(dir,'capacity-assignment.json'),JSON.stringify(assignment),{flag:'wx'})}catch(error){if(error.code!=='EEXIST')throw error;if(JSON.stringify(JSON.parse(await readFile(join(dir,'capacity-assignment.json'),'utf8')))!==JSON.stringify(assignment))throw Error('Capacity assignment checkpoint changed')}return execute()};
 const processResult=inspectTools?await execute():await withLocalInferenceSlot(admitted,{lockPath:env.PERSONA_LOCAL_INFERENCE_LOCK});
 await writeFile(join(dir,'process-'+randomUUID()+'.json'),JSON.stringify({exitCode:processResult.status,error:processResult.error?.message??null,stdout:processResult.stdout,stderr:processResult.stderr,approved:false,published:false}),{flag:'wx'});
 if(processResult.error||processResult.status!==0)throw Error('Bounded Hermes task did not complete; saved artifacts retained');
 if(inspectTools){const result=JSON.parse(processResult.stdout);if(result.status!=='TOOLS_INSPECTED'||result.modelCalls!==0||JSON.stringify([...result.tools].sort())!==JSON.stringify(['read_job_input','save_job_result']))throw Error('Hermes exposed unexpected tools');return result}
 return verifyCheckedHermesResult(dir,job.inputSha256);
 }finally{if(productionLock){await productionLock.close();await unlink(lockPath)}}
}
const allowlist=new Set([
 'tools/persona-task-operations.test.mjs',
 'tools/persona-orchestration-e2e.test.mjs',
 'tools/persona-release-gate.test.mjs',
 'tools/persona-evidence.test.mjs',
 'tools/persona-marketing-audit.test.mjs',
 'tools/persona-experiment-planner.test.mjs',
 'tools/persona-marketing-production.test.mjs',
 'tools/persona-production-brief.test.mjs'
]);
export function validateExecution(task){
 if(task?.kind==='production'&&task.execution?.type==='hermes-checked'&&Object.keys(task.execution).length===1&&process.env.PERSONA_HERMES_CHECKED_ENABLED==='1')return 'hermes-checked';
 if(task?.kind==='production'&&task.execution?.type==='local-draft'&&['persona-audit','topics','carousel','tiktok','life-os-audit'].includes(task.execution.target)&&Object.keys(task.execution).every(k=>['type','target'].includes(k)))return 'local-draft';
 if(task?.kind==='production'&&task.execution?.type==='reference-index'&&Object.keys(task.execution).length===1)return 'reference-index';
 if(!task||task.kind!=='engineering'||task.execution?.type!=='node-test'||!allowlist.has(task.execution.file))
  throw Error('Task execution not explicitly allowlisted');
 return task.execution.file;
}
/** Fail before expensive inference if Persona cannot receive/open the completed draft. */
export async function preflightProductionReview(previewUrl,fetchImpl=fetch){
 const url=new URL(previewUrl);if(url.protocol!=='http:'||!['127.0.0.1','localhost'].includes(url.hostname)||url.username||url.password)throw Error('Local Persona review URL required');
 const base=url.origin+'/persona-worker',health=await fetchImpl(base+'/health',{signal:AbortSignal.timeout(5000)});
 if(!health.ok)throw Error('Persona review Worker unavailable');const h=await health.json();if(h.service!=='persona-media-worker'||!h.token)throw Error('Persona review Worker identity unavailable');
 const response=await fetchImpl(base+'/editorial-production',{headers:{'X-Persona-Worker-Token':h.token},signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw Error('Persona production handoff unavailable');const inbox=await response.json();if(inbox.version!==1||inbox.status!=='READ_ONLY'||!Array.isArray(inbox.items))throw Error('Persona production handoff not configured');if(inbox.capabilities?.producerReceipts!==true)throw Error('Persona Worker must support producer receipts before production');
 return {status:'PASS',workerAvailable:true,handoffConfigured:true};
}
async function exportExistingPersonaCanvas(directory,env){
   const rendered=await runLocalProcess(process.execPath,[join(root,'tools/persona-production-carousel-browser-e2e.mjs')],{cwd:root,encoding:'utf8',timeout:5400000,maxBuffer:4*1024*1024,windowsHide:true,
    env:{...env,PERSONA_PRODUCTION_VISUAL_REVIEW:'1',PERSONA_PRODUCTION_HANDOFF_ID:basename(directory),PERSONA_PRODUCTION_OUTPUT:join(directory,'export'),PERSONA_PREVIEW_URL:env.PERSONA_PUBLICATION_PREVIEW_URL}});
   await writeFile(join(directory,'canvas-export-log.json'),JSON.stringify({exitCode:rendered.status,error:rendered.error?.message??null,stdout:rendered.stdout,stderr:rendered.stderr},null,2),{flag:'wx'});
   if(rendered.error||rendered.status!==0){const detail=rendered.error?.message||(rendered.stderr??'').match(/^(?:[A-Za-z]*Error(?: \[[^\]]+\])?): .+$/m)?.[0]||('exit '+rendered.status);throw Object.assign(Error('Persona Canvas export failed: '+detail.slice(0,400)+'; writer checkpoint retained'),{code:'PERSONA_CANVAS_EXPORT_FAILED'})}

}
/** One bounded feedback turn through the existing editor/renderer; never approves art. */
export async function finishAutonomousCarouselExport({directory,publicationDate,taskId,env=process.env,exporter=exportExistingPersonaCanvas,produce=generateAutonomousLocalCarousel,resumeReview=false,resultDirectory=directory}){
 let active=directory,final,plan,parentDraft;
 for(let round=0;round<2;round++){
  if(!(resumeReview&&round===0))await exporter(active,env);
  const summary=JSON.parse(await readFile(join(active,'export/visual-review-summary.json'),'utf8'));
  if(summary.slidesReviewed!==5||!['AUTHOR_REVIEW_REQUIRED','NEEDS_REVISION'].includes(summary.status)||summary.approved!==false||summary.published!==false)throw Error('Incomplete rendered-slide review; retain checkpoint');
  final={status:summary.status,computationStatus:'COMPLETED',materialStatus:summary.status==='NEEDS_REVISION'?'NEEDS_REVISION':'AWAITING_AUTHOR',authorApproval:'PENDING',productionExport:join(active,'export'),producerDirectory:active,correctionAttempts:round,approved:false,published:false};
  if(plan&&round===1){const after=JSON.parse(await readFile(join(active,'draft.json'),'utf8')).value.draft,renderedAfter=JSON.parse(await readFile(join(active,'export/draft.json'),'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;return '{"slides":[]}'}));after.slides=after.slides.map((s,i)=>({...s,renderAdjustments:{...s.renderAdjustments,fit:renderedAfter.slides[i]?.background?.fit??'cover',photoTreatment:renderedAfter.slides[i]?.background?.photoTreatment}}));const opinions=await Promise.all(Array.from({length:5},(_,i)=>readFile(join(active,'export/visual-review-'+(i+1)+'.json'),'utf8').then(JSON.parse)));const proof=evaluateVisualCorrections(plan,parentDraft,after,opinions);const produced=JSON.parse(await readFile(join(active,'draft.json'),'utf8')).value,sourceReview=JSON.parse(await readFile(join(active,'source-editorial-review.json'),'utf8').catch(()=>'{"articleConsistency":null}'));await writeFile(join(active,'creative-memory-verification.json'),JSON.stringify(verifyCreativeMemoryApplication(produced.creativeMemory,after,sourceReview.articleConsistency,renderedAfter,opinions),null,2),{flag:'wx'});await writeFile(join(active,'correction-evidence.json'),JSON.stringify({...proof,beforeDirectory:directory,afterDirectory:active},null,2),{flag:'wx'});if(proof.status==='NEEDS_REVISION'){final.status='NEEDS_REVISION';final.materialStatus='NEEDS_REVISION'}}
  if(summary.status==='AUTHOR_REVIEW_REQUIRED'||round===1)break;
  const remarks=[],opinions=[];
  for(let i=1;i<=5;i++){const opinion=JSON.parse(await readFile(join(active,'export/visual-review-'+i+'.json'),'utf8'));opinions.push(opinion);for(const issue of opinion.issues??[])if(issue.severity==='major')remarks.push(('Слайд '+i+': '+issue.observation+' '+issue.change).slice(0,600));if(Object.values(opinion.scores??{}).some(v=>v<=2)&&!(opinion.issues??[]).some(v=>v.severity==='major'))remarks.push('Слайд '+i+': критик оценил визуальное соответствие не выше 2/5. Проверь изображение и его смысл по каталогу.')}
  plan=planVisualCorrections(opinions);const assetIndices=imageOnlyCorrectionIndices(opinions),visualOnly=assetIndices!==null;

  if(!remarks.length)throw Error('Visual revision has no actionable evidence');
  const source=active,raw=await readFile(join(source,'draft.json'),'utf8'),feedbackFile=join(resultDirectory,'action-bound-feedback.json');parentDraft=JSON.parse(raw).value.draft;const renderedBefore=JSON.parse(await readFile(join(source,'export/draft.json'),'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;return '{"slides":[]}'}));parentDraft.slides=parentDraft.slides.map((s,i)=>({...s,renderAdjustments:{...s.renderAdjustments,fit:renderedBefore.slides[i]?.background?.fit??'cover',photoTreatment:renderedBefore.slides[i]?.background?.photoTreatment}}));
  await writeFile(feedbackFile,JSON.stringify({producerSha256:createHash('sha256').update(raw).digest('hex'),publicationDate,scope:'production-correction',plan,...(env.PERSONA_AUTHOR_WORK_TITLE?{authorWorkTitle:env.PERSONA_AUTHOR_WORK_TITLE}:{}),remarks:plan.issues.map(i=>'Слайд '+(i.index+1)+': '+i.observation+' '+i.change)},null,2),{flag:'wx'});
  // Legacy writer can only change copy, asset, fit or photo treatment.
  // Keep the real export and the actionable plan for a layout-capable editor.
  const requiresDesign=plan.issues.some(i=>i.severity==='major'&&['layout','typography'].includes(i.action));
  if(requiresDesign){
   final.designRevision={reason:'DESIGN_EDITOR_REQUIRED',feedbackFile};
   break;
  }
  active=join(dirname(directory),randomUUID()+'-CAROUSEL-CORRECTION');await mkdir(active);
  const report=await produce({publicationDate,env:{...env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:source,PERSONA_EDITORIAL_FEEDBACK_FILE:feedbackFile},onEvidence:async(name,value)=>writeFile(join(active,name+'.json'),JSON.stringify(value,null,2),{flag:'wx'})});
  if(report.readiness?.content==='BLOCKED')throw Error('Editorial correction remains content-blocked; checkpoint retained');
  const text=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value:report,approved:false,published:false},null,2);
  await writeFile(join(active,'draft.json'),text,{flag:'wx'});
  await writeFile(join(active,'producer-receipt.json'),JSON.stringify({kind:'LOCAL_UNCONFIRMED_DRAFT',status:'READY_FOR_RENDER',technicalStatus:'WRITER_COMPLETED',approved:false,published:false,taskId,stdout:JSON.stringify(report),artifacts:[{path:'draft.json',sha256:createHash('sha256').update(text).digest('hex')}],qualityApproved:false},null,2),{flag:'wx'});
 }
 if(active!==directory){const receipt=JSON.parse(await readFile(join(active,'producer-receipt.json'),'utf8'));await writeFile(join(active,'execution.json'),JSON.stringify({...receipt,status:final.materialStatus==='NEEDS_REVISION'?'BLOCKED':'PASS',technicalStatus:'COMPLETED',computationStatus:'COMPLETED',materialStatus:final.materialStatus,authorApproval:'PENDING',visualStatus:final.status,productionExport:final.productionExport,finishedAt:new Date().toISOString()},null,2),{flag:'wx'})}
 await writeFile(join(resultDirectory,'production-result.json'),JSON.stringify(final,null,2),{flag:'wx'});return final;
}
export async function executeLocalTest({input,id,output,expectedRevision,timeoutMs=120000,resumeCheckpoint,revisionNotes,correctionOnly=false,produceDraft=generateAutonomousLocalCarousel,productionExport=finishAutonomousCarouselExport,hermesRunner=runCheckedHermesTask}={}){
 if(!Number.isInteger(expectedRevision)||expectedRevision<0)throw Error('Expected board revision required');
 if(!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>3600000)throw Error('Invalid timeout');
 const file=resolve(input),dir=resolve(output);
 const board=JSON.parse(await readFile(file,'utf8'));
 validateTaskBoard(board);
 if((board.revision??0)!==expectedRevision)throw Error('Revision conflict');
 const task=board.tasks.find(x=>x.id===id);
 if(!task||task.status!=='READY')throw Error('Task must be READY');
 if(task.dependsOn.some(dep=>board.tasks.find(x=>x.id===dep)?.status!=='DONE'))throw Error('Dependencies incomplete');
 const script=validateExecution(task);
 const reference=script==='reference-index',draft=script==='local-draft',hermes=script==='hermes-checked';
 if(resumeCheckpoint!==undefined&&(!draft||task.execution.target!=='carousel'))throw Error('Only carousel draft checkpoints can resume');
 const absolute=resolve(root,script);
 if(isAbsolute(script)||relative(root,absolute).startsWith('..'))throw Error('Invalid script path');
 // Reserve output before any execution, never overwrite previous evidence.
 await mkdir(dir);
 const startedAt=new Date().toISOString();
 let execution,autonomous=false;
 try{
  const running=await updateBoard({input:file,id,to:'RUNNING',expectedRevision});
  let result;
  if(correctionOnly){
   if(!resumeCheckpoint||!draft||task.execution.target!=='carousel')throw Error('Correction-only requires an existing carousel checkpoint');
   autonomous=true;const source=resolve(resumeCheckpoint);
   const exported=await productionExport({directory:source,publicationDate:JSON.parse(await readFile(join(source,'draft.json'),'utf8')).value.draft.publicationDate,taskId:id,resumeReview:true,resultDirectory:dir});
   execution={schemaVersion:1,kind:'LOCAL_UNCONFIRMED_DRAFT',taskId:id,startedAt,finishedAt:new Date().toISOString(),status:exported.materialStatus==='NEEDS_REVISION'?'BLOCKED':'PASS',technicalStatus:'COMPLETED',computationStatus:'COMPLETED',materialStatus:exported.materialStatus,visualStatus:exported.status,authorApproval:'PENDING',approved:false,published:false,productionExport:exported.productionExport,parentCheckpoint:source,correctionOnly:true};
   await writeFile(join(dir,'execution.json'),JSON.stringify(execution,null,2),{flag:'wx'});
   const next=await updateBoard({input:file,id,to:execution.status==='BLOCKED'?'BLOCKED':'DONE',expectedRevision:running.revision,note:'One action-bound correction of saved PNG review; no topic/writer replay and no author approval'});
   return {...execution,revision:next.revision};
  }
  if(hermes){
   const contextRoot=process.env.PERSONA_NIGHT_CONTEXT_DIR;if(!contextRoot)throw Error('Explicit checked Hermes context required');const source=await readFile(join(resolve(contextRoot),'hermes.json'),'utf8');if(Buffer.byteLength(source)>6000)throw Error('Oversized Hermes assignment');const context=JSON.parse(source);
   if(Object.keys(context).some(k=>!['inputFile','prompt','reasoning'].includes(k)))throw Error('Unexpected Hermes assignment field');
   const report=await hermesRunner({...context,directory:join(resolve(contextRoot),'hermes-jobs',task.id),budgetSeconds:Math.min(900,Math.floor(timeoutMs/1000))});if(report.status!=='SAVED_FOR_REVIEW'||report.approved!==false||report.published!==false)throw Error('Checked Hermes result not ready for review');result={status:0,stdout:JSON.stringify(report),stderr:''};
  }else if(reference||draft){
   const localInference=referenceProviderOptions();
   const cache=process.env.PERSONA_YANDEX_CACHE_DIR,model=process.env.PERSONA_CAROUSEL_VISION_MODEL;
   if(!cache||!model||!localInference)throw Error('Explicit local reference cache/model/profile required; no cloud fallback');
   let report,ok,artifacts=[];
   if(draft){
    const contextRoot=process.env.PERSONA_NIGHT_CONTEXT_DIR;if(!contextRoot)throw Error('Explicit private night context directory required');
    const context=await readFile(join(resolve(contextRoot),task.execution.target+'.json'),'utf8');if(Buffer.byteLength(context)>24000)throw Error('Night input too large');
    autonomous=task.execution.target==='carousel'&&JSON.parse(context).workflow==='autonomous-production';
    if(autonomous&&(!process.env.PERSONA_PUBLICATION_PREVIEW_URL||!process.env.PERSONA_PLAYWRIGHT_MODULE||!process.env.CHROME_PATH))throw Error('Existing Persona Canvas export runtime must be configured before autonomous production');
    if(autonomous)await preflightProductionReview(process.env.PERSONA_PUBLICATION_PREVIEW_URL);
    const callbacks={
     onRawResponse:async response=>{await writeFile(join(dir,'response-'+response.round+'.json'),JSON.stringify(response,null,2),{flag:'wx'})},
     onCheckpoint:async checkpoint=>{await writeFile(join(dir,'generation-'+checkpoint.round+'.json'),JSON.stringify(checkpoint,null,2),{flag:'wx'})}};
    report=autonomous?await produceDraft({publicationDate:JSON.parse(context).publicationDate,timeoutMs,env:process.env,...callbacks,resumeCheckpoint,revisionNotes,onEvidence:async(name,value)=>{await writeFile(join(dir,name+'.json'),JSON.stringify(value,null,2),{flag:'wx'})}}):await generateLocalDraft(context,model,{...localInference,target:task.execution.target,timeoutMs:Math.min(timeoutMs,localInference.timeoutMs),totalBudgetMs:timeoutMs,resumeCheckpoint,revisionNotes,...callbacks});
    const text=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:task.execution.target,value:report,approved:false,published:false},null,2);
    await writeFile(join(dir,'draft.json'),text,{flag:'wx'});artifacts=[{path:'draft.json',sha256:createHash('sha256').update(text).digest('hex')}];ok=true;
   }else{report=await indexReferences({cache,model,limit:1,localInference:{...localInference,timeoutMs:Math.min(timeoutMs,localInference.timeoutMs)},log:()=>{}});ok=report.errors.length===0&&report.blocked===0&&(report.analyzed+report.reused)>0;}
   result={status:ok?0:1,stdout:JSON.stringify(report),stderr:'',artifacts};
  }else result=await runLocalProcess(process.execPath,['--test',absolute],{
   cwd:root,encoding:'utf8',timeout:timeoutMs,maxBuffer:4*1024*1024,
   env:{...process.env,CI:'true'}
  });
  const success=!result.error&&result.status===0;
  let contentBlocked=draft&&success&&JSON.parse(result.stdout).readiness?.content==='BLOCKED';
  execution={schemaVersion:1,kind:hermes?'LOCAL_HERMES_REPORT':draft?'LOCAL_UNCONFIRMED_DRAFT':reference?'LOCAL_REFERENCE_INDEX':'LOCAL_NODE_TEST',taskId:id,script,startedAt,
   finishedAt:new Date().toISOString(),status:contentBlocked?'BLOCKED':success?'PASS':'FAIL',technicalStatus:success?'COMPLETED':'FAILED',contentStatus:draft&&success?(JSON.parse(result.stdout).readiness?.content??'UNCONFIRMED'):null,
   exitCode:result.status,error:result.error?.message??null,
   stdout:(result.stdout??'').slice(-100000),stderr:(result.stderr??'').slice(-100000),
   command:hermes?['installed native Hermes','checked file tools','hard child deadline']:draft?['existing local provider','structured draft only']:reference?['existing indexReferences','limit=1']:['node','--test',script],shellUsed:false,qualityApproved:false};
  if(draft)execution.artifacts=result.artifacts;
  const proof=join(dir,'execution.json');
  const needsExport=autonomous&&success&&!contentBlocked;
  if(needsExport)await writeFile(join(dir,'producer-receipt.json'),JSON.stringify({...execution,status:'READY_FOR_RENDER',technicalStatus:'WRITER_COMPLETED',writerFinishedAt:execution.finishedAt,finishedAt:undefined,approved:false,published:false},null,2)+'\n',{flag:'wx'});
  else await writeFile(proof,JSON.stringify(execution,null,2)+'\n',{flag:'wx'});
  if(needsExport){
   const exported=await productionExport({directory:dir,publicationDate:JSON.parse(result.stdout).draft.publicationDate,taskId:id});
   execution.productionExport=exported.productionExport;execution.visualStatus=exported.status;
   if(exported.status==='NEEDS_REVISION'){contentBlocked=true;execution.status='BLOCKED';execution.contentStatus='VISUAL_REVISION_REQUIRED'}
   execution.finishedAt=new Date().toISOString();await writeFile(proof,JSON.stringify(execution,null,2)+'\n',{flag:'wx'});
  }
  const next=await updateBoard({input:file,id,to:contentBlocked?'BLOCKED':success?'DONE':'FAILED',
   expectedRevision:running.revision,evidence:success?(draft?'Unconfirmed local draft saved; not implementation or author approval':reference?'Bounded local reference index saved evidence':'Allowlisted local test exited successfully'):undefined,
   note:success?(draft?'Read draft.json and verify every claim independently':reference?'Reference observation checkpoint saved; not author approval':'Local test completed'):'Local operation failed; inspect execution.json',
   evidenceFile:success&&!contentBlocked?proof:undefined});
  return {...execution,revision:next.revision,reportSha256:createHash('sha256').update(JSON.stringify(execution)).digest('hex')};
 }catch(error){
  // Controlled failure is terminal; abrupt termination is recovered from its saved lease.
  if(autonomous&&execution)await writeFile(join(dir,'execution.json'),JSON.stringify({...execution,status:'FAIL',technicalStatus:'FAILED',finishedAt:new Date().toISOString(),error:error.message},null,2)+'\n',{flag:'wx'}).catch(()=>{});
  await writeFile(join(dir,'executor-error.json'),JSON.stringify({taskId:id,error:error.message,at:new Date().toISOString()},null,2)+'\n',{flag:'wx'}).catch(()=>{});
  try{const latest=JSON.parse(await readFile(file,'utf8'));if(latest.tasks.find(t=>t.id===id)?.status==='RUNNING')await updateBoard({input:file,id,to:'BLOCKED',expectedRevision:latest.revision??0,note:'Local execution stopped: '+String(error.message).slice(0,500)+'; saved artifacts retained for verified continuation'})}catch(stateError){await writeFile(join(dir,'executor-state-error.json'),JSON.stringify({error:stateError.message,originalError:error.message}),{flag:'wx'}).catch(()=>{})}
  throw error;
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2),flag=x=>{const i=args.indexOf(x);return i<0?undefined:args[i+1]};
 const input=flag('--input'),id=flag('--id'),output=flag('--output'),revision=flag('--revision');
 if(!input||!id||!output||revision===undefined||!/^[0-9]+$/.test(revision)){
  console.error('Usage: node tools/persona-local-executor.mjs --input BOARD --id TASK --output NEW_DIRECTORY --revision N');
  process.exitCode=2;
 }else executeLocalTest({input,id,output,expectedRevision:Number(revision)})
  .then(x=>{console.log(JSON.stringify({taskId:id,status:x.status,revision:x.revision}));if(x.status!=='PASS')process.exitCode=1})
  .catch(e=>{console.error(e.message);process.exitCode=1});
}
