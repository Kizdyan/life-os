#!/usr/bin/env node
/**
 * Explicit local executor for allowlisted tests, reference indexing and production.
 * Autonomous research reads only free allowlisted editorial hosts.
 * No arbitrary shell commands, paid fallback, merge or publishing.
 */
import {spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,basename,dirname} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {validateTaskBoard} from './persona-task-dispatcher.mjs';
import {updateBoard} from './persona-task-journal.mjs';
import {indexReferences,referenceProviderOptions,generateLocalDraft} from './persona-reference-intelligence.mjs';
import {generateAutonomousLocalCarousel} from './persona-carousel-research.mjs';

const root=resolve(import.meta.dirname,'..');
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
 if(!response.ok)throw Error('Persona production handoff unavailable');const inbox=await response.json();if(inbox.version!==1||inbox.status!=='READ_ONLY'||!Array.isArray(inbox.items))throw Error('Persona production handoff not configured');
 return {status:'PASS',workerAvailable:true,handoffConfigured:true};
}
async function exportExistingPersonaCanvas(directory,env){
   const rendered=spawnSync(process.execPath,[join(root,'tools/persona-production-carousel-browser-e2e.mjs')],{cwd:root,encoding:'utf8',timeout:5400000,maxBuffer:4*1024*1024,windowsHide:true,
    env:{...env,PERSONA_PRODUCTION_VISUAL_REVIEW:'1',PERSONA_PRODUCTION_HANDOFF_ID:basename(directory),PERSONA_PRODUCTION_OUTPUT:join(directory,'export'),PERSONA_PREVIEW_URL:env.PERSONA_PUBLICATION_PREVIEW_URL}});
   await writeFile(join(directory,'canvas-export-log.json'),JSON.stringify({exitCode:rendered.status,error:rendered.error?.message??null,stdout:rendered.stdout,stderr:rendered.stderr},null,2),{flag:'wx'});
   if(rendered.error||rendered.status!==0)throw Error('Persona Canvas export did not complete; text checkpoint preserved');

}
/** One bounded feedback turn through the existing editor/renderer; never approves art. */
export async function finishAutonomousCarouselExport({directory,publicationDate,taskId,env=process.env,exporter=exportExistingPersonaCanvas,produce=generateAutonomousLocalCarousel}){
 let active=directory,final;
 for(let round=0;round<2;round++){
  await exporter(active,env);
  const summary=JSON.parse(await readFile(join(active,'export/visual-review-summary.json'),'utf8'));
  if(summary.slidesReviewed!==5||!['AUTHOR_REVIEW_REQUIRED','NEEDS_REVISION'].includes(summary.status)||summary.approved!==false||summary.published!==false)throw Error('Incomplete rendered-slide review; retain checkpoint');
  final={status:summary.status,productionExport:join(active,'export'),producerDirectory:active,correctionAttempts:round,approved:false,published:false};
  if(summary.status==='AUTHOR_REVIEW_REQUIRED'||round===1)break;
  const remarks=[];
  for(let i=1;i<=5;i++){const opinion=JSON.parse(await readFile(join(active,'export/visual-review-'+i+'.json'),'utf8'));for(const issue of opinion.issues??[])if(issue.severity==='major')remarks.push(('Слайд '+i+': '+issue.observation+' '+issue.change).slice(0,600));if(Object.values(opinion.scores??{}).some(v=>v<=2)&&!(opinion.issues??[]).some(v=>v.severity==='major'))remarks.push('Слайд '+i+': критик оценил визуальное соответствие не выше 2/5. Проверь изображение и его смысл по каталогу.')}
  if(!remarks.length)throw Error('Visual revision has no actionable evidence');
  const source=active,raw=await readFile(join(source,'draft.json'),'utf8'),feedbackFile=join(source,'visual-editorial-feedback.json');
  await writeFile(feedbackFile,JSON.stringify({producerSha256:createHash('sha256').update(raw).digest('hex'),publicationDate,remarks:remarks.slice(0,8).map(r=>r.slice(0,300))},null,2),{flag:'wx'});
  active=join(dirname(directory),randomUUID()+'-CAROUSEL-CORRECTION');await mkdir(active);
  const report=await produce({publicationDate,env:{...env,PERSONA_PRODUCTION_WRITER_CHECKPOINT_DIR:source,PERSONA_EDITORIAL_FEEDBACK_FILE:feedbackFile},onEvidence:async(name,value)=>writeFile(join(active,name+'.json'),JSON.stringify(value,null,2),{flag:'wx'})});
  if(report.readiness?.content==='BLOCKED')throw Error('Editorial correction remains content-blocked; checkpoint retained');
  const text=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:'carousel',value:report,approved:false,published:false},null,2);
  await writeFile(join(active,'draft.json'),text,{flag:'wx'});
  await writeFile(join(active,'execution.json'),JSON.stringify({kind:'LOCAL_UNCONFIRMED_DRAFT',status:'PASS',taskId,stdout:JSON.stringify(report),artifacts:[{path:'draft.json',sha256:createHash('sha256').update(text).digest('hex')}],qualityApproved:false},null,2),{flag:'wx'});
 }
 await writeFile(join(directory,'production-result.json'),JSON.stringify(final,null,2),{flag:'wx'});return final;
}
export async function executeLocalTest({input,id,output,expectedRevision,timeoutMs=120000,resumeCheckpoint,revisionNotes}={}){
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
 const reference=script==='reference-index',draft=script==='local-draft';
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
  if(reference||draft){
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
    report=autonomous?await generateAutonomousLocalCarousel({publicationDate:JSON.parse(context).publicationDate,timeoutMs,env:process.env,...callbacks,resumeCheckpoint,revisionNotes,onEvidence:async(name,value)=>{await writeFile(join(dir,name+'.json'),JSON.stringify(value,null,2),{flag:'wx'})}}):await generateLocalDraft(context,model,{...localInference,target:task.execution.target,timeoutMs:Math.min(timeoutMs,localInference.timeoutMs),totalBudgetMs:timeoutMs,resumeCheckpoint,revisionNotes,...callbacks});
    const text=JSON.stringify({status:'UNCONFIRMED_LOCAL_DRAFT',target:task.execution.target,value:report,approved:false,published:false},null,2);
    await writeFile(join(dir,'draft.json'),text,{flag:'wx'});artifacts=[{path:'draft.json',sha256:createHash('sha256').update(text).digest('hex')}];ok=true;
   }else{report=await indexReferences({cache,model,limit:1,localInference:{...localInference,timeoutMs:Math.min(timeoutMs,localInference.timeoutMs)},log:()=>{}});ok=report.errors.length===0&&report.blocked===0&&(report.analyzed+report.reused)>0;}
   result={status:ok?0:1,stdout:JSON.stringify(report),stderr:'',artifacts};
  }else result=spawnSync(process.execPath,['--test',absolute],{
   cwd:root,encoding:'utf8',timeout:timeoutMs,maxBuffer:4*1024*1024,
   env:{...process.env,CI:'true'}
  });
  const success=!result.error&&result.status===0;
  let contentBlocked=draft&&success&&JSON.parse(result.stdout).readiness?.content==='BLOCKED';
  execution={schemaVersion:1,kind:draft?'LOCAL_UNCONFIRMED_DRAFT':reference?'LOCAL_REFERENCE_INDEX':'LOCAL_NODE_TEST',taskId:id,script,startedAt,
   finishedAt:new Date().toISOString(),status:contentBlocked?'BLOCKED':success?'PASS':'FAIL',technicalStatus:success?'COMPLETED':'FAILED',contentStatus:draft&&success?(JSON.parse(result.stdout).readiness?.content??'UNCONFIRMED'):null,
   exitCode:result.status,error:result.error?.message??null,
   stdout:(result.stdout??'').slice(-100000),stderr:(result.stderr??'').slice(-100000),
   command:draft?['existing local provider','structured draft only']:reference?['existing indexReferences','limit=1']:['node','--test',script],shellUsed:false,qualityApproved:false};
  if(draft)execution.artifacts=result.artifacts;
  const proof=join(dir,'execution.json');
  await writeFile(proof,JSON.stringify(execution,null,2)+'\n',{flag:'wx'});
  if(autonomous&&success&&!contentBlocked){
   const exported=await finishAutonomousCarouselExport({directory:dir,publicationDate:JSON.parse(result.stdout).draft.publicationDate,taskId:id});
   execution.productionExport=exported.productionExport;execution.visualStatus=exported.status;
   if(exported.status==='NEEDS_REVISION'){contentBlocked=true;execution.status='BLOCKED';execution.contentStatus='VISUAL_REVISION_REQUIRED'}
  }
  const next=await updateBoard({input:file,id,to:contentBlocked?'BLOCKED':success?'DONE':'FAILED',
   expectedRevision:running.revision,evidence:success?(draft?'Unconfirmed local draft saved; not implementation or author approval':reference?'Bounded local reference index saved evidence':'Allowlisted local test exited successfully'):undefined,
   note:success?(draft?'Read draft.json and verify every claim independently':reference?'Reference observation checkpoint saved; not author approval':'Local test completed'):'Local operation failed; inspect execution.json',
   evidenceFile:success&&!contentBlocked?proof:undefined});
  return {...execution,revision:next.revision,reportSha256:createHash('sha256').update(JSON.stringify(execution)).digest('hex')};
 }catch(error){
  // A RUNNING task is intentionally not retried or marked DONE on infrastructure failure.
  await writeFile(join(dir,'executor-error.json'),JSON.stringify({taskId:id,error:error.message,at:new Date().toISOString()},null,2)+'\n',{flag:'wx'}).catch(()=>{});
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
