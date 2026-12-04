/** Read-only diagnostics: bounded journals/loopback status, never inference or job control. */
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {FOLDERS} from './persona-yandex-library.mjs';
export const RUNTIME_PROTOCOL=1;
/** Capture at process/module startup, never recompute an old Worker's identity
 * from a subsequently changed HEAD. No paths or Git diagnostics leave this helper. */
export function readPersonaBuildIdentity({run=spawnSync}={}){
 const root=fileURLToPath(new URL('../',import.meta.url));
 const call=args=>run('git',['-c','safe.directory='+root,'-C',root,...args],{encoding:'utf8',timeout:2000,maxBuffer:65536,windowsHide:true,env:{...process.env,GIT_OPTIONAL_LOCKS:'0'}});
 try{
  const head=call(['rev-parse','HEAD']),revision=String(head.stdout??'').trim();
  if(head.status!==0||!/^([a-f0-9]{40}|[a-f0-9]{64})$/.test(revision))return {revision:null,dirty:null,verified:false};
  const status=call(['status','--porcelain','--untracked-files=no']);
  const dirty=status.status===0?Boolean(String(status.stdout??'').trim()):null;
  return {revision,dirty,verified:dirty===false};
 }catch{return {revision:null,dirty:null,verified:false}}
}
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
async function report(path,max=16*1024*1024){
 try{
  const s=await stat(path);if(!s.isFile()||s.size>max)return {status:'INVALID'};
  const data=JSON.parse(await readFile(path,'utf8'));
  if(!data||typeof data!=='object'||Array.isArray(data))return {status:'INVALID'};
  return {status:'PRESENT',data,mtimeMs:s.mtimeMs};
 }catch(e){return {status:e.code==='ENOENT'?'MISSING':'INVALID'}}
}
const taskText=v=>typeof v==='string'?v.replace(/Bearer\s+\S+|(?:token|api_key|password)=\S+/gi,'[скрыто]').replace(/[A-Za-z]:[\\/][^\s;,]+/g,'[локальный путь]').slice(0,600):'';
const taskTime=(value,now)=>{const n=Date.parse(value??'');return Number.isFinite(n)&&n>=0&&n<=now+5000?n:null};
function pidAlive(pid){if(!Number.isSafeInteger(pid)||pid<=0)return null;try{process.kill(pid,0);return true}catch(e){return e.code==='ESRCH'?false:null}}
/** Sources are server-side configuration, not a new task store. Missing evidence stays unknown. */
export async function inspectRuntimeTasks({sources=[],now=Date.now(),processAlive=pidAlive,fetchImpl=fetch}={}){
 try{if(typeof sources==='string')sources=JSON.parse(sources);if(!Array.isArray(sources)||sources.length>16)throw Error();}
 catch{return {status:'INVALID_CONFIGURATION',items:[]}}
 const items=await Promise.all(sources.map(async(source,index)=>{
  const task={id:String(source?.id??index).slice(0,80),title:taskText(source?.title)||'Локальная задача',executor:taskText(source?.executor)||'Не указан',status:'UNAVAILABLE',stage:'Нет доступного журнала',startedAt:null,durationMs:null,lastActivityAt:null,activityKind:null,heartbeatFresh:null,completedSteps:[],reason:null,etaAt:null,progressPercent:null,deadlineAt:null};
  try{
   let raw,mtime,supervisor=false;
   if(source.kind==='supervisor'){
    const url=new URL(source.url);if(url.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.pathname!=='/api/status'||url.search||url.username||url.password)throw Error('Разрешён только локальный status endpoint');
    const response=await fetchImpl(url.href,{method:'GET',redirect:'error',signal:AbortSignal.timeout(1500)});if(!response.ok)throw Error('Статус очереди недоступен');const text=await response.text();if(text.length>65536)throw Error('Слишком большой статус очереди');raw=JSON.parse(text);supervisor=true;
    if(Number.isFinite(raw.heartbeat_age_seconds)&&raw.heartbeat_age_seconds>=0)raw.heartbeatAt=new Date(now-raw.heartbeat_age_seconds*1000).toISOString();
   }else{
    if(!['batch','qualification'].includes(source.kind)||typeof source.path!=='string')throw Error('Не настроен источник задачи');
    const found=await report(source.path,65536);if(found.status!=='PRESENT')throw Error('Журнал недоступен или повреждён');raw=found.data;mtime=found.mtimeMs;
    if(source.kind==='batch'&&source.continuationPath){
     const continuation=(await report(source.continuationPath,65536)).data;
     const wrapperStart=taskTime(continuation?.startedAt,now),batchStart=taskTime(raw.startedAt,now);
     if(continuation?.status==='WAITING_EXISTING_LOCAL_INFERENCE'&&wrapperStart!==null&&(batchStart===null||wrapperStart>batchStart))raw={...continuation,status:'WAITING',stage:'Ожидание занятого локального исполнителя',reason:'Предыдущее вычисление ещё не завершено',completedSteps:['Продолжение с контрольной точки подготовлено']};
     else if(wrapperStart!==null&&batchStart!==null&&taskTime(continuation?.executionStartedAt,now)!==null&&Math.abs(batchStart-Date.parse(continuation.executionStartedAt))<10000){raw={...raw,startedAt:continuation.startedAt,finishedAt:raw.finishedAt??continuation.finishedAt};delete raw.elapsedMs;}
    }
   }
   task.computationStatus=raw.computationStatus??null;task.materialStatus=raw.materialStatus??null;task.authorApproval=raw.authorApproval??null;
   const start=taskTime(raw.startedAt,now),heartbeat=taskTime(raw.heartbeatAt,now),finish=taskTime(raw.finishedAt,now);
   const activity=finish??heartbeat??taskTime(raw.updatedAt,now)??(Number.isFinite(mtime)&&mtime<=now+5000?mtime:null);
   let status=raw.paused===true?'PAUSED':String(raw.status??'UNKNOWN').toUpperCase(),owner=Number.isSafeInteger(raw.pid)?raw.pid:null;
   if(source.kind==='qualification'&&!owner&&source.lockPath){const lock=await report(source.lockPath,8192);if(start!==null&&Math.abs(lock.mtimeMs-start)<30000)owner=lock.data?.pid??null;}
   const active=['RUNNING','WAITING','WAITING_EXISTING_LOCAL_INFERENCE','RUNNING_EXISTING_BATCH'].includes(status),alive=active?processAlive(owner):null;
   if(active&&alive===false){status='INTERRUPTED';task.reason='Процесс завершился без итоговой записи; продолжение не подтверждено'}
   else if(active&&alive!==true){status='UNCONFIRMED';task.reason='Журнал не подтверждает, что исполнитель ещё работает'}
   task.status=status;task.startedAt=start===null?null:new Date(start).toISOString();task.lastActivityAt=activity===null?null:new Date(activity).toISOString();task.activityKind=finish!==null?'finished':heartbeat!==null?'heartbeat':activity!==null?'journal':null;task.heartbeatFresh=heartbeat===null?null:now-heartbeat<=90000;
   const terminal=['FAILED','BLOCKED','BLOCKED_OR_FAILED','RESOURCE_BLOCKED','FINISHED','COMPLETED','SAVED_FOR_REVIEW','PASS','STOPPED'].includes(status);
   const end=finish??(terminal?heartbeat:null);
   task.durationMs=start===null?null:end!==null?Math.max(0,end-start):terminal&&Number.isFinite(raw.elapsedMs)&&raw.elapsedMs>=0?raw.elapsedMs:terminal&&Number.isFinite(raw.seconds)&&raw.seconds>=0?raw.seconds*1000:active&&alive===true?Math.max(0,now-start):null;
   task.stage=taskText(raw.stage??raw.phase)||(/IMAGE_|WORK_IDENTITY_MISMATCH/.test(raw.error??'')?'Подбор изображений':source.kind==='qualification'?(status==='SAVED_FOR_REVIEW'?'Результат сохранён для просмотра':terminal?'Локальный запрос завершён':'Запрос к локальной модели'):supervisor?(raw.current_job_id?'Выполнение задания':'Нет выполняемого задания'):'Этап в журнале не указан');
   task.reason=task.reason||taskText(raw.error??raw.reason)||(supervisor?(raw.paused?'Очередь приостановлена; ':'')+(raw.queue?.waiting_codex?`${raw.queue.waiting_codex} задания ожидают Codex`:'Исполняемое задание не выбрано'):null);
   task.completedSteps=Array.isArray(raw.completedSteps)?raw.completedSteps.filter(s=>typeof s==='string').slice(0,12).map(taskText):[];
   if(source.kind==='qualification'){if(/^[a-f0-9]{64}$/i.test(raw.frameSha256??''))task.completedSteps.push('Контрольный кадр прочитан');if(raw.admission)task.completedSteps.push('Ресурсный допуск проверен');if(status==='SAVED_FOR_REVIEW')task.completedSteps.push('Результат сохранён');}
   for(const result of (Array.isArray(raw.results)?raw.results:[]).slice(0,10))if(['PASS','DONE','COMPLETED'].includes(result.status))task.completedSteps.push(taskText(result.id)||'Шаг завершён');
   if(start!==null&&Number.isFinite(raw.deadlineSec)&&raw.deadlineSec>0&&raw.deadlineSec<=86400)task.deadlineAt=new Date(start+raw.deadlineSec*1000).toISOString();
   const progress=raw.progress;
   if(progress?.measured===true&&Number.isFinite(progress.completed)&&Number.isFinite(progress.total)&&progress.total>0&&progress.completed>=0&&progress.completed<=progress.total){
    task.progressPercent=Math.round(progress.completed/progress.total*1000)/10;
    const measuredAt=taskTime(progress.measuredAt,now);
    if(status==='RUNNING'&&alive===true&&measuredAt!==null&&now-measuredAt<=90000&&progress.completed>0&&Number.isFinite(progress.elapsedMs)&&progress.elapsedMs>0&&progress.total>progress.completed){const remaining=progress.elapsedMs/progress.completed*(progress.total-progress.completed)-(now-measuredAt);if(remaining>0&&remaining<=7*86400000)task.etaAt=new Date(now+remaining).toISOString();}
   }
   return task;
  }catch{task.reason='Источник статуса недоступен или некорректен';return task}
 }));
 return {status:!sources.length?'NOT_CONFIGURED':items.some(t=>t.status==='UNAVAILABLE')?'PARTIAL':'AVAILABLE',items};
}
export async function inspectPersonaRuntime({cache,backgroundEnabled=false,now=Date.now(),taskSources=[],processAlive,fetchImpl}={}){
 const result={version:RUNTIME_PROTOCOL,checkedAt:new Date(now).toISOString(),cache:cache?'CONFIGURED':'NOT_CONFIGURED',personal:{status:'UNKNOWN',total:null},references:{status:'UNKNOWN',total:null},photos:{status:'UNKNOWN',scored:null,selected:null},frameIndex:{status:'UNKNOWN',indexed:null},videoIndex:{status:'UNKNOWN',indexed:null},backgroundEnabled:Boolean(backgroundEnabled),publicationApproved:false};
 result.tasks=await inspectRuntimeTasks({sources:taskSources,now,processAlive,fetchImpl});
 if(!cache)return result;
 const catalog=async folder=>{
  const r=await report(join(cache,'catalogs',folder,'persona-assets-v1.json'));
  if(r.status!=='PRESENT')return {status:r.status,total:null};
  return r.data.kind==='persona-local-library-v1'&&Array.isArray(r.data.assets)?{status:'INDEXED',total:r.data.assets.filter(a=>a.availability==='local').length}:{status:'INVALID',total:null};
 };
 const [personal,references,scores,final,progress,frames,videos]=await Promise.all([
  catalog(FOLDERS[0]),catalog(FOLDERS[1]),
  report(join(cache,'about-me','photo-scores.json')),report(join(cache,'START-RESULT.json'),65536),
  report(join(cache,'about-me','photo-progress.json'),65536),
  report(join(cache,'catalogs',FOLDERS[1],'reference-evidence-v1.json')),
  report(join(cache,'catalogs',FOLDERS[1],'reference-video-progress.json'),1024*1024)
 ]);
 result.personal=personal;result.references=references;
 const rows=scores.data?.rows;
 const validRows=Array.isArray(rows)&&rows.length<=5000?new Set(rows.filter(r=>r&&/^[a-f0-9]{64}$/i.test(r.sha256)&&['portrait','screen','stage','music','editorial'].every(k=>Number.isFinite(r.scores?.[k])&&r.scores[k]>=0&&r.scores[k]<=10)&&typeof r.reason==='string').map(r=>r.sha256)).size:null;
 const p=progress.data,f=final.data,heartbeat=Date.parse(p?.heartbeatAt??'');
 const running=p?.state==='running';
 result.photos={
  status:running?(Number.isFinite(heartbeat)&&now-heartbeat<=90000&&heartbeat<=now+5000?'RECENT_HEARTBEAT':'STALE_HEARTBEAT'):
    validRows===null?(scores.status==='PRESENT'?'UNSUPPORTED_CHECKPOINT':scores.status):
    validRows===0?'NO_SCORES':'SCORES_AVAILABLE',
  scored:validRows,selected:count(f?.shortlistCount),legacyReportedCount:count(f?.photoCount),
  legacyResult:['PASS','PARTIAL','NO_CANDIDATES'].includes(f?.photoStatus)?f.photoStatus:null
 };
 result.frameIndex={status:frames.status==='PRESENT'?(frames.data.version===1&&Array.isArray(frames.data.rows)?'INDEXED':'INVALID'):frames.status,indexed:Array.isArray(frames.data?.rows)?frames.data.rows.length:null};
 const v=videos.data;
 result.videoIndex={status:videos.status==='PRESENT'?(v.version==='reference-video-v1'?'REPORT_AVAILABLE':'INVALID'):videos.status,indexed:Number.isSafeInteger(v?.analyzed)&&Number.isSafeInteger(v?.reused)?count(v.analyzed+v.reused):null};
 return result;
}
