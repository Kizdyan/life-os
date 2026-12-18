#!/usr/bin/env node
import {readIndependentEditorialFeedback} from './persona-editorial-handoff.mjs';
/**
 * Explicit opt-in, sequential, offline batch execution of allowlisted test tasks.
 * No autonomous retries, paid AI calls, merges or publishing.
 */
import {readFile,mkdir,writeFile,rename,unlink,statfs,stat} from 'node:fs/promises';
import {freemem} from 'node:os';
import {randomUUID,createHash} from 'node:crypto';
import {resolve,join,relative,isAbsolute,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {dispatch} from './persona-task-dispatcher.mjs';
import {validateExecution,executeLocalTest} from './persona-local-executor.mjs';
import {updateBoard} from './persona-task-journal.mjs';
import {lockProductionSchedule} from './persona_orchestrator.mjs';

/** Night mode is an adapter over the SAME board, dispatcher, journal and executor.
 * It cannot grant creative approvals, publish, install tools or execute arbitrary commands. */
export function summarizeMaterials(results){
 if(results.some(r=>['NEEDS_REVISION','VISUAL_REVISION_REQUIRED'].includes(r.materialStatus)))return 'NEEDS_REVISION';
 if(results.some(r=>r.status?.startsWith('BLOCKED')||r.status==='FAIL'||r.materialStatus==='BLOCKED'))return 'BLOCKED';
 const materials=results.filter(r=>r.materialStatus);
 if(!materials.length)return 'NOT_APPLICABLE';
 return materials.every(r=>r.status==='PASS'&&r.hasExport===true&&['AUTHOR_REVIEW_REQUIRED','AWAITING_AUTHOR'].includes(r.materialStatus))?'AWAITING_AUTHOR':'UNCONFIRMED';
}
export function nightResourceGuard(sample){
 const reasons=[];
 for(const [key,min,reason] of [['availableRamBytes',4*1024**3,'RAM_LOW'],['systemDiskFreeBytes',1024**3,'SYSTEM_DISK_LOW'],['workingDiskFreeBytes',10*1024**3,'WORKING_DISK_LOW']])
  if(!Number.isFinite(sample?.[key])||sample[key]<min)reasons.push(reason);
 if(!Number.isInteger(sample?.loadedHeavyModels)||sample.loadedHeavyModels<0||sample.loadedHeavyModels>1)reasons.push('MULTIPLE_HEAVY_MODELS');
 return {status:reasons.length?'BLOCKED':'PASS',reasons};
}
async function probeNightResources(output){
 const disk=async path=>{const s=await statfs(path);return s.bavail*s.bsize};
 // Unknown local inference status blocks unattended work instead of guessing.
 let heavy=0;
 for(const port of [11434,11435]){
  try{const r=await fetch(`http://127.0.0.1:${port}/api/ps`,{signal:AbortSignal.timeout(3000),redirect:'error'});if(!r.ok)throw Error('Inference status unavailable');const data=await r.json();if(!Array.isArray(data.models))throw Error('Invalid inference status');heavy+=data.models.filter(m=>Number(m.size)>8*1024**3).length}
  catch(e){if(!['ECONNREFUSED'].includes(e.cause?.code))throw e}
 }
 return {availableRamBytes:freemem(),systemDiskFreeBytes:await disk(process.platform==='win32'?(process.env.SystemDrive??'C:')+'/':'/'),workingDiskFreeBytes:await disk(output),loadedHeavyModels:heavy};
}
async function assertNightLeaseAvailable(input){
 try{const lease=JSON.parse(await readFile(resolve(input)+'.night-state.json','utf8'));if(lease.status==='RUNNING'){if(!Number.isSafeInteger(lease.pid)||lease.pid<=0)throw Object.assign(Error('Unverifiable live job lease'),{code:'LIVE_JOB_LEASE'});let live=true;try{process.kill(lease.pid,0)}catch(error){if(error.code==='ESRCH')live=false;else if(error.code!=='EPERM')throw error}if(live)throw Object.assign(Error('Refusing recovery of a live job; preserve its state'),{code:'LIVE_JOB_LEASE'})}}catch(error){if(error.code!=='ENOENT')throw error}
}
export async function recoverNightTasks({input}){
 await assertNightLeaseAvailable(input);
 let interrupted;
 try{const raw=await readFile(resolve(input)+'.night-state.json','utf8'),lease=JSON.parse(raw);if(lease.status==='RUNNING'){const archive=resolve(input)+'.interrupted-'+randomUUID()+'.json';await writeFile(archive,raw,{flag:'wx'});interrupted={...lease,status:'INTERRUPTED',previousStateArchive:archive,recoveredAt:new Date().toISOString(),recoveryReason:'Recorded owner PID no longer exists; saved results retained, explicit continuation required'}}}catch(error){if(error.code!=='ENOENT')throw error}
 const board=JSON.parse(await readFile(input,'utf8'));dispatch(board,{maxConcurrent:1});let revision=board.revision??0;
 for(const task of board.tasks.filter(t=>t.status==='RUNNING')){
  const result=await updateBoard({input,id:task.id,to:'BLOCKED',expectedRevision:revision,note:'Interrupted execution retained for inspection; no automatic duplicate inference or side effects'});revision=result.revision;
 }
 if(interrupted)await saveNight(resolve(input)+'.night-state.json',interrupted);
}
export async function saveNight(path,value,{renameFile=rename,sleep=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const temp=path+'.'+randomUUID()+'.tmp';try{await writeFile(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});for(let attempt=0;;attempt++){try{await renameFile(temp,path);break}catch(error){if(!['EPERM','EACCES','EBUSY'].includes(error.code)||attempt>=5)throw error;await sleep([20,50,100,250,500][attempt])}}}finally{await unlink(temp).catch(()=>{})}
}
export async function runNightBatch({input,output,maxTasks=50,maxDurationMs=12*3600000,resourceProbe=probeNightResources,resumeFrom,correctionOnly=false,waitForSlotMs=0,feedbackFile,resumeStoppedTaskId}={}){
 if(!Number.isInteger(waitForSlotMs)||waitForSlotMs<0||waitForSlotMs>14400000)throw Error('Invalid bounded production-slot wait');
 if(resumeStoppedTaskId&&(!resumeFrom||maxTasks!==1||!/^[-A-Za-z0-9_]{1,80}$/.test(resumeStoppedTaskId)))throw Error('Stopped continuation requires one checkpoint and one named task');
 if(resumeFrom&&maxTasks!==1)throw Error('Checkpoint resume requires exactly one task');
 if(!Number.isInteger(maxTasks)||maxTasks<1||maxTasks>50||!Number.isInteger(maxDurationMs)||maxDurationMs<1000||maxDurationMs>12*3600000)throw Error('Invalid bounded night limits');
 const boardPath=resolve(input),out=resolve(output);await mkdir(out,{recursive:true});
 const lockPath=join(out,'.night.lock');let lock;const slotDeadline=Date.now()+waitForSlotMs;
 while(!lock){try{lock=await lockProductionSchedule(lockPath)}catch(error){if(!/Job locked by live or unknown owner/.test(error.message)||Date.now()>=slotDeadline)throw error;await new Promise(r=>setTimeout(r,Math.min(5000,slotDeadline-Date.now())))}}
 let boardLock;try{boardLock=await lockProductionSchedule(boardPath+'.night.lock')}catch(error){await lock.close();await unlink(lockPath);throw error}
 const runId=randomUUID(),start=Date.now();
 const previousFeedback=process.env.PERSONA_EDITORIAL_FEEDBACK_FILE;if(feedbackFile)process.env.PERSONA_EDITORIAL_FEEDBACK_FILE=resolve(feedbackFile);
 const previousCheckpoint=process.env.PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR;
 if(resumeFrom)process.env.PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR=resolve(resumeFrom);
 const canonicalStateFile=boardPath+'.night-state.json';
 const state={schemaVersion:1,kind:'EXISTING_LOCAL_BATCH_NIGHT',canonicalStateFile,boardPath,runId,pid:process.pid,startedAt:new Date().toISOString(),status:'RUNNING',executed:0,results:[],publicationApproved:false,mergeApproved:false};
 let heartbeat=null,writing=Promise.resolve();
 const snapshot=()=>{const save=async()=>{const value={...state,heartbeatAt:new Date().toISOString()};await saveNight(canonicalStateFile,value);try{await saveNight(join(out,'night-state.json'),value)}catch(error){state.compatibilityMirrorError=error.message}};writing=writing.then(save,save);return writing};
 try{
  await assertNightLeaseAvailable(boardPath);
  await recoverNightTasks({input:boardPath});
  const sample=await resourceProbe(out),guard=nightResourceGuard(sample);state.resources=sample;
  if(guard.status!=='PASS'){state.status='RESOURCE_BLOCKED';state.reasons=guard.reasons;await snapshot();return state}
  if(resumeFrom){const b=JSON.parse(await readFile(boardPath,'utf8')),pending=b.tasks.filter(t=>t.kind==='production'&&t.execution?.type==='local-draft'&&t.execution.target==='carousel'&&['QUEUED','BLOCKED','FAILED','READY'].includes(t.status));if(pending.length!==1)throw Error('Exactly one recoverable carousel task required');if(pending[0].status!=='READY')await updateBoard({input:boardPath,id:pending[0].id,to:'READY',expectedRevision:b.revision??0,note:'Explicit continuation from saved writer; no repeat topic or draft generation'})}
  await snapshot();heartbeat=setInterval(()=>{void snapshot().catch(()=>{})},5000);
  for(let i=0;i<maxTasks&&Date.now()-start<maxDurationMs;i++){
   let stopping=false;try{const stop=JSON.parse(await readFile(join(out,'STOP'),'utf8'));if(stop.kind!=='persona-night-stop-v1'||typeof stop.requested!=='boolean')throw Error('Invalid stop marker retained for inspection');if(stop.requested){if(!resumeStoppedTaskId){state.status='STOPPED';break}stopping=true}}catch(e){if(e.code!=='ENOENT')throw e}
   const currentGuard=nightResourceGuard(await resourceProbe(out));if(currentGuard.status!=='PASS'){state.status='RESOURCE_BLOCKED';state.reasons=currentGuard.reasons;break}
   const board=JSON.parse(await readFile(boardPath,'utf8')),selected=dispatch(board,{maxConcurrent:1}).selected[0];if(!selected)break;
   const task=board.tasks.find(t=>t.id===selected.id);if(stopping&&task.id!==resumeStoppedTaskId){state.status='STOPPED';break}if(stopping)state.stopOverride={taskId:task.id,scope:'explicit-single-checkpoint-continuation',stopMarkerRetained:true};let revision=board.revision??0;
   try{validateExecution(task)}catch{
    const r=await updateBoard({input:boardPath,id:task.id,to:'BLOCKED',expectedRevision:revision,note:'Capability unavailable: no explicitly allowlisted local executor. No cloud fallback.'});
    state.results.push({id:task.id,status:'BLOCKED_CAPABILITY',revision:r.revision});await snapshot();continue;
   }
   const attempts=(board.history??[]).filter(h=>h.taskId===task.id&&h.to==='RUNNING').length;
   if(attempts>=2&&!resumeFrom){await updateBoard({input:boardPath,id:task.id,to:'BLOCKED',expectedRevision:revision,note:'Two-attempt ceiling reached; explicit inspection required'});state.results.push({id:task.id,status:'BLOCKED',reason:'ATTEMPT_LIMIT'});await snapshot();continue}
   if(task.status==='QUEUED')revision=(await updateBoard({input:boardPath,id:task.id,to:'READY',expectedRevision:revision})).revision;
   const taskOutput=join(out,runId+'-'+task.id);state.active={taskId:task.id,directory:taskOutput};await snapshot();
   const result=await executeLocalTest({input:boardPath,id:task.id,output:taskOutput,expectedRevision:revision,correctionOnly,...(correctionOnly?{resumeCheckpoint:resumeFrom}:{}),timeoutMs:Math.min(task.execution?.type==='local-draft'?3600000:task.execution?.type==='reference-index'?1800000:task.execution?.type==='hermes-checked'?900000:120000,Math.max(1000,maxDurationMs-(Date.now()-start)))});
   state.executed++;state.results.push({id:task.id,status:result.status,materialStatus:result.materialStatus??result.visualStatus??result.contentStatus??null,hasExport:Boolean(result.productionExport&&result.visualStatus==='AUTHOR_REVIEW_REQUIRED')});await snapshot();
  }
  if(state.status==='RUNNING')state.status='FINISHED';state.computationStatus='COMPLETED';state.materialStatus=summarizeMaterials(state.results);state.authorApproval='PENDING';state.elapsedMs=Date.now()-start;await snapshot();
  await writeFile(join(out,'morning-'+runId+'.md'),'# Local night run\n\n'+state.status+'\n\n'+state.results.map(r=>'- '+r.id+': '+r.status).join('\n')+'\n\nTechnical execution only. No author approval or publication.\n',{flag:'wx'});
  return state;
 }catch(error){
  if(error.code==='LIVE_JOB_LEASE')throw error;
  state.status='FAILED';state.error=String(error.message??'Local production failure').slice(0,1000);state.elapsedMs=Date.now()-start;if(heartbeat){clearInterval(heartbeat);heartbeat=null}try{await snapshot()}catch(checkpointError){await writeFile(boardPath+'.failed-'+runId+'.json',JSON.stringify({...state,checkpointError:checkpointError.message}),{flag:'wx'}).catch(()=>{})}throw error;
 }finally{if(feedbackFile){if(previousFeedback===undefined)delete process.env.PERSONA_EDITORIAL_FEEDBACK_FILE;else process.env.PERSONA_EDITORIAL_FEEDBACK_FILE=previousFeedback}if(resumeFrom){if(previousCheckpoint===undefined)delete process.env.PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR;else process.env.PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR=previousCheckpoint}if(heartbeat)clearInterval(heartbeat);await writing.catch(()=>{});await boardLock.close();await unlink(boardPath+'.night.lock');await lock.close();await unlink(lockPath)}
}

export async function runBatch({input,output,maxTasks=10}={}){
 if(!Number.isInteger(maxTasks)||maxTasks<1||maxTasks>50)throw Error('Invalid batch limit');
 const boardPath=resolve(input),out=resolve(output);
 const initial=JSON.parse(await readFile(boardPath,'utf8'));
 // Preflight before reserving output: reject any initially runnable task
 // without explicit local execution metadata.
 const first=dispatch(initial,{maxConcurrent:1});
 for(const item of first.selected)validateExecution(initial.tasks.find(t=>t.id===item.id));
 await mkdir(out);
 const results=[];
 for(let i=0;i<maxTasks;i++){
  const board=JSON.parse(await readFile(boardPath,'utf8'));
  const plan=dispatch(board,{maxConcurrent:1});
  if(!plan.selected.length)break;
  const item=plan.selected[0],task=board.tasks.find(t=>t.id===item.id);
  try{validateExecution(task)}
  catch(error){results.push({id:item.id,status:'BLOCKED_UNSUPPORTED',error:error.message});break}
  try{
   let revision=board.revision??0;
   if(task.status==='QUEUED'){
    const ready=await updateBoard({input:boardPath,id:item.id,to:'READY',expectedRevision:revision});
    revision=ready.revision;
   }
   const result=await executeLocalTest({input:boardPath,id:item.id,output:join(out,'task-'+String(i+1).padStart(3,'0')),expectedRevision:revision});
   results.push({id:item.id,status:result.status,revision:result.revision});
   if(result.status!=='PASS')break;
  }catch(error){results.push({id:item.id,status:'EXECUTION_ERROR',error:error.message});break}
 }
 const summary={schemaVersion:1,kind:'LOCAL_BATCH',results,executed:results.filter(x=>['PASS','FAIL'].includes(x.status)).length,
  status:results.some(x=>x.status!=='PASS')?'STOPPED_FOR_REVIEW':'COMPLETED_WITHIN_LIMIT',
  mergeApproved:false,publicationApproved:false};
 await writeFile(join(out,'batch-summary.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});
 return summary;
}
/** Prepare a task for the existing queue; no topic or publication copy is supplied. */
export async function prepareAutonomousCarouselJob({directory,publicationDate,handoffRoot=process.env.PERSONA_EDITORIAL_HANDOFF_DIR}){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(publicationDate??'')||!Number.isFinite(Date.parse(publicationDate+'T12:00:00Z'))||new Date(publicationDate+'T12:00:00Z').toISOString().slice(0,10)!==publicationDate)throw Error('Invalid production date');
 const dir=resolve(directory),contextRoot=join(dir,'contexts'),input=join(dir,'board.json'),id='CAROUSEL-'+publicationDate;
 await mkdir(contextRoot,{recursive:true});
 const context={workflow:'autonomous-production',publicationDate};
 try{await writeFile(join(contextRoot,'carousel.json'),JSON.stringify(context),{flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e;if(JSON.stringify(JSON.parse(await readFile(join(contextRoot,'carousel.json'),'utf8')))!==JSON.stringify(context))throw Error('Existing context differs; preserved unchanged')}
 const board={schemaVersion:1,revision:0,tasks:[{id,title:'Autonomous carousel '+publicationDate,kind:'production',priority:'P0',status:'QUEUED',dependsOn:[],acceptance:'Source-backed draft, real PNG and author review; never publish',execution:{type:'local-draft',target:'carousel'}}],history:[]};
 try{await writeFile(input,JSON.stringify(board,null,2)+'\n',{flag:'wx'})}catch(e){if(e.code!=='EEXIST')throw e;const old=JSON.parse(await readFile(input,'utf8'));dispatch(old);if(old.tasks.length!==1||old.tasks[0].id!==id||old.tasks[0].execution?.target!=='carousel')throw Error('Existing task differs; preserved unchanged')}
 return {input,contextRoot,output:handoffRoot?resolve(handoffRoot):join(dir,'run'),publicationDate,approved:false,published:false};
}
/** A bounded date reserve over the existing per-date queue, not another executor. */
export async function prepareAutonomousCarouselReserve({directory,startDate,days=5,handoffRoot}={}){
 if(!Number.isInteger(days)||days<1||days>5)throw Error('Invalid workday reserve length');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(startDate??''))throw Error('Invalid reserve date');
 const date=new Date(startDate+'T12:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==startDate)throw Error('Invalid reserve date');
 const jobs=[];while(jobs.length<days){const day=date.toISOString().slice(0,10);if(![0,6].includes(date.getUTCDay()))jobs.push(await prepareAutonomousCarouselJob({directory:join(resolve(directory),day),publicationDate:day,handoffRoot}));date.setUTCDate(date.getUTCDate()+1)}
 return jobs;
}
export async function carouselReserveEvidence(job){
 const board=JSON.parse(await readFile(job.input,'utf8')),task=board.tasks[0];if(task.status!=='DONE')return {ready:false,status:task.status};
 try{
  const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),inside=path=>{const rel=relative(job.output,resolve(path));if(rel.startsWith('..')||isAbsolute(rel))throw Error('Export outside handoff root');return resolve(path)};
  const state=JSON.parse(await readFile(job.input+'.night-state.json','utf8'));let directory=state.active?.taskId===task.id?inside(state.active.directory):null;
  const legacy=!directory&&/^[a-f0-9-]{36}$/.test(state.runId??'')&&/^[a-f0-9]{64}$/.test(state.productionResultSha256??'');if(legacy)directory=inside(join(job.output,state.runId+'-'+task.id));if(!directory)throw Error('Missing completed job identity');
  const raw=await readFile(join(directory,'execution.json')),proof=JSON.parse(raw),event=board.history?.findLast(e=>e.taskId===task.id&&e.to==='DONE');
  let final=proof;if(legacy){const result=await readFile(join(directory,'production-result.json'));if(hash(result)!==state.productionResultSha256)throw Error('Migrated export evidence changed');const value=JSON.parse(result);if(value.approved!==false||value.published!==false)throw Error('Unexpected approval');final={visualStatus:value.status,productionExport:value.productionExport};}
  if(event?.evidenceVerification?.sha256!==hash(raw)||proof.status!=='PASS'||proof.technicalStatus!=='COMPLETED'||final.visualStatus!=='AUTHOR_REVIEW_REQUIRED')throw Error('Missing completed export evidence');
  const output=inside(final.productionExport),summary=JSON.parse(await readFile(join(output,'visual-review-summary.json'),'utf8')),qa=JSON.parse(await readFile(join(output,'browser-QA.json'),'utf8'));
  if(summary.status!=='AUTHOR_REVIEW_REQUIRED'||summary.slidesReviewed!==5||summary.approved!==false||summary.published!==false||qa.previewMatchesExport!==true||qa.paidRequests!==0||!Array.isArray(qa.sha256)||qa.sha256.length!==5)throw Error('Incomplete PNG QA');
  for(let i=1;i<=5;i++){const file='slide-'+String(i).padStart(2,'0')+'.png',path=join(output,file);if((await stat(path)).size>16*1024*1024)throw Error('Oversized PNG');const bytes=await readFile(path);if(bytes.length<24||bytes.readUInt32BE(16)!==1080||bytes.readUInt32BE(20)!==1350||qa.sha256.find(a=>a.file===file)?.sha256!==hash(bytes))throw Error('Exported PNG changed')}
  const feedback=await readIndependentEditorialFeedback(dirname(output),hash(await readFile(join(dirname(output),'draft.json'))),job.publicationDate);if(feedback)return {ready:false,technicalReady:true,status:'INDEPENDENT_NEEDS_REVISION',output,sourceUrl:feedback.sourceUrl,accepted:false};
  return {ready:true,status:'READY_FOR_AUTHOR_REVIEW',output,accepted:false};
 }catch(error){return {ready:false,status:'EVIDENCE_MISSING',error:error.message}}
}
export async function runAutonomousCarouselReserve({directory,startDate,days=5,handoffRoot=process.env.PERSONA_EDITORIAL_HANDOFF_DIR,maxDurationMs=12*3600000,waitForSlotMs=0,runJob=runNightBatch}={}){
 if(!Number.isInteger(maxDurationMs)||maxDurationMs<1000||maxDurationMs>12*3600000)throw Error('Invalid reserve duration');
 const jobs=await prepareAutonomousCarouselReserve({directory,startDate,days,handoffRoot}),started=Date.now(),oldContext=process.env.PERSONA_NIGHT_CONTEXT_DIR;
 const state={version:1,kind:'EXISTING_PERSONA_PUBLICATION_RESERVE',startDate,startedAt:new Date().toISOString(),status:'RUNNING',readyCount:0,jobs:[],publicationApproved:false};const stateFile=join(resolve(directory),'reserve-'+startDate+'.json');
 try{await saveNight(stateFile,state);for(const job of jobs){const remaining=maxDurationMs-(Date.now()-started);if(remaining<1000){state.status='TIME_LIMIT';break}process.env.PERSONA_NIGHT_CONTEXT_DIR=job.contextRoot;
 const before=await carouselReserveEvidence(job);let result;
 try{result=before.ready||before.status==='EVIDENCE_MISSING'?{status:'FINISHED',results:[],reused:before.ready}:await runJob({input:job.input,output:job.output,maxTasks:1,maxDurationMs:remaining,waitForSlotMs})}catch(error){if(!['COMMONS_SOURCE_UNAVAILABLE','EDITORIAL_REVIEW_BLOCKED'].includes(error.code)&&!String(error.message).startsWith('VISUAL_ASSET_MISSING:'))throw error;result={status:'PUBLICATION_BLOCKED',results:[{status:'BLOCKED',reason:error.message}]}}
 const evidence=await carouselReserveEvidence(job);if(evidence.ready)state.readyCount++;state.jobs.push({publicationDate:job.publicationDate,board:job.input,controllerStatus:result.status,production:evidence,results:result.results,reused:result.reused===true});await saveNight(stateFile,state);
 if(!['FINISHED','PUBLICATION_BLOCKED'].includes(result.status)){state.status=result.status;break}}
 if(state.status==='RUNNING')state.status=state.readyCount===jobs.length?'FINISHED':'NEEDS_REVIEW';return state;
 }catch(error){state.status='FAILED';state.error=error.message;throw error}finally{state.finishedAt=new Date().toISOString();state.elapsedMs=Date.now()-started;if(oldContext===undefined)delete process.env.PERSONA_NIGHT_CONTEXT_DIR;else process.env.PERSONA_NIGHT_CONTEXT_DIR=oldContext;await saveNight(stateFile,state)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const args=process.argv.slice(2),flag=x=>{const i=args.indexOf(x);return i<0?undefined:args[i+1]};
 let input=flag('--input'),output=flag('--output');const limit=flag('--max-tasks'),date=flag('--carousel-date');
 const reserveDate=flag('--reserve-start');
 if(reserveDate){try{if(!args.includes('--night')||!output||date||input)throw Error('Reserve requires --night --output ROOT; no separate input/date');const options={directory:output,startDate:reserveDate,days:Number(flag('--reserve-days')??5),handoffRoot:process.env.PERSONA_EDITORIAL_HANDOFF_DIR};const result=args.includes('--prepare-only')?{status:'PREPARED',jobs:await prepareAutonomousCarouselReserve(options)}:await runAutonomousCarouselReserve({...options,maxDurationMs:Number(flag('--max-hours')??12)*3600000,waitForSlotMs:args.includes('--wait-for-slot')?14400000:0});console.log(JSON.stringify(result));if(!['PREPARED','FINISHED','STOPPED'].includes(result.status))process.exitCode=1}catch(error){console.error(error.message);process.exitCode=1}}
 else {
 if(date){try{if(!args.includes('--night'))throw Error('--carousel-date requires --night');const job=await prepareAutonomousCarouselJob({directory:output,publicationDate:date});input=job.input;output=job.output;process.env.PERSONA_NIGHT_CONTEXT_DIR=job.contextRoot;if(args.includes('--prepare-only')){console.log(JSON.stringify({status:'PREPARED',...job}));process.exit(0)}}catch(e){console.error(e.message);process.exit(2)}}
 if(!input||!output){console.error('Usage: node tools/persona-local-batch.mjs --input BOARD --output NEW_DIRECTORY [--max-tasks 10]');process.exitCode=2}
 else (args.includes('--night')?runNightBatch:runBatch)({input,output,maxTasks:limit===undefined?(date?1:10):Number(limit),...(args.includes('--night')?{resumeFrom:flag('--resume-from'),correctionOnly:args.includes('--correction-only'),resumeStoppedTaskId:flag('--resume-stopped-task'),feedbackFile:flag('--editorial-feedback'),waitForSlotMs:args.includes('--wait-for-slot')?14400000:0}:{})})
  .then(x=>{console.log(JSON.stringify(x));if(!['COMPLETED_WITHIN_LIMIT','FINISHED','STOPPED'].includes(x.status))process.exitCode=1})
  .catch(e=>{console.error(e.message);process.exitCode=1});
 }
}
