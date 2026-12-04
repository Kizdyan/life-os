import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectPersonaRuntime,readPersonaBuildIdentity,inspectRuntimeTasks} from './persona-runtime-status.mjs';
import {FOLDERS} from './persona-yandex-library.mjs';

test('task panel reads failed batch evidence without inventing progress or changing journals',async()=>{
 const root=await mkdtemp(join(tmpdir(),'runtime-tasks-'));
 try{
  const path=join(root,'state.json'),raw=JSON.stringify({status:'FAILED',pid:42,startedAt:'2026-12-03T10:36:27Z',heartbeatAt:'2026-12-03T10:36:45Z',elapsedMs:18000,executed:0,results:[],error:'IMAGE_RELEVANCE_BLOCKED: wrong film'});
  await writeFile(path,raw);
  const result=await inspectRuntimeTasks({sources:[{id:'carousel',kind:'batch',path,title:'Карусель',executor:'Persona'}],now:Date.parse('2026-12-03T11:00:00Z'),processAlive:()=>false});
  const task=result.items[0];assert.equal(task.status,'FAILED');assert.equal(task.durationMs,18000);assert.equal(task.stage,'Подбор изображений');assert.match(task.reason,/wrong film/);assert.equal(task.progressPercent,null);assert.equal(task.etaAt,null);assert.equal(await readFile(path,'utf8'),raw);
 }finally{await rm(root,{recursive:true,force:true})}
});

test('stale qualification distinguishes live owner, stopped owner and unavailable evidence',async()=>{
 const root=await mkdtemp(join(tmpdir(),'runtime-owner-'));
 try{
  const path=join(root,'state.json');await writeFile(path,JSON.stringify({status:'RUNNING',pid:42,startedAt:'2026-12-03T10:00:00Z',heartbeatAt:'2026-12-03T10:01:00Z',deadlineSec:900,frameSha256:'a'.repeat(64),admission:{warm:false}}));
  const options={sources:[{id:'qwen',kind:'qualification',path,title:'Квалификация',executor:'Qwen'}],now:Date.parse('2026-12-03T10:05:00Z')};
  const live=(await inspectRuntimeTasks({...options,processAlive:()=>true})).items[0];assert.equal(live.status,'RUNNING');assert.equal(live.heartbeatFresh,false);assert.equal(live.durationMs,300000);assert.equal(live.etaAt,null);assert.equal(live.deadlineAt,'2026-12-03T10:15:00.000Z');assert.ok(live.completedSteps.length);
  const dead=(await inspectRuntimeTasks({...options,processAlive:()=>false})).items[0];assert.equal(dead.status,'INTERRUPTED');assert.equal(dead.durationMs,null);
  const unknown=(await inspectRuntimeTasks({...options,processAlive:()=>null})).items[0];assert.equal(unknown.status,'UNCONFIRMED');
  const missing=(await inspectRuntimeTasks({sources:[{...options.sources[0],path:join(root,'missing')}]})).items[0];assert.equal(missing.status,'UNAVAILABLE');
 }finally{await rm(root,{recursive:true,force:true})}
});

test('supervisor task status only reads a bounded loopback endpoint and requires measured progress',async()=>{
 let calls=0;
 const result=await inspectRuntimeTasks({sources:[{id:'supervisor',kind:'supervisor',url:'http://127.0.0.1:8787/api/status',title:'Очередь',executor:'Supervisor'}],fetchImpl:async(url,options)=>{calls++;assert.equal(options.method,'GET');return new Response(JSON.stringify({status:'PAUSED',paused:true,current_job_id:null,heartbeat_age_seconds:5,queue:{waiting_codex:2},progressPercent:99,etaAt:'tomorrow'}))}});
 assert.equal(calls,1);assert.equal(result.items[0].status,'PAUSED');assert.match(result.items[0].reason,/2/);assert.equal(result.items[0].progressPercent,null);assert.equal(result.items[0].etaAt,null);
 await inspectRuntimeTasks({sources:[{id:'bad',kind:'supervisor',url:'https://example.com/api/status'}],fetchImpl:()=>{throw Error('must not fetch')}}).then(r=>assert.equal(r.items[0].status,'UNAVAILABLE'));
 const empty=await inspectPersonaRuntime({taskSources:[]});assert.deepEqual(empty.tasks.items,[]);
});

test('new waiting continuation supersedes an old failure, and measured ETA expires',async()=>{
 const root=await mkdtemp(join(tmpdir(),'runtime-progress-'));
 try{
  const path=join(root,'state.json'),continuationPath=join(root,'continuation.json'),now=Date.parse('2026-12-03T10:05:00Z');
  await writeFile(path,JSON.stringify({status:'FAILED',startedAt:'2026-12-02T10:00:00Z',error:'old failure'}));
  await writeFile(continuationPath,JSON.stringify({status:'WAITING_EXISTING_LOCAL_INFERENCE',pid:42,startedAt:'2026-12-03T10:00:00Z'}));
  const waiting=(await inspectRuntimeTasks({sources:[{id:'carousel',kind:'batch',path,continuationPath}],now,processAlive:()=>true})).items[0];assert.equal(waiting.status,'WAITING');assert.equal(waiting.durationMs,300000);assert.ok(!waiting.reason.includes('old failure'));
  const state={status:'RUNNING',pid:42,startedAt:'2026-12-03T10:00:00Z',progress:{measured:true,completed:2,total:10,elapsedMs:10000,measuredAt:new Date(now).toISOString()}};
  await writeFile(path,JSON.stringify(state));
  const options={sources:[{id:'qwen',kind:'qualification',path}],processAlive:()=>true};
  const measured=(await inspectRuntimeTasks({...options,now})).items[0];assert.equal(measured.progressPercent,20);assert.equal(measured.etaAt,new Date(now+40000).toISOString());
  assert.equal((await inspectRuntimeTasks({...options,now:now+100000})).items[0].etaAt,null);
  await writeFile(path,JSON.stringify({...state,status:'SAVED_FOR_REVIEW',seconds:123.4,progress:undefined}));
  const saved=(await inspectRuntimeTasks({...options,now})).items[0];assert.equal(saved.durationMs,123400);assert.equal(saved.stage,'Результат сохранён для просмотра');assert.ok(saved.completedSteps.includes('Результат сохранён'));
  assert.equal((await inspectRuntimeTasks({sources:'not JSON'})).status,'INVALID_CONFIGURATION');
 }finally{await rm(root,{recursive:true,force:true})}
});
test('source identity abstains on unknown or dirty worktrees without exposing Git diagnostics',()=>{
 const runFor=(head,status)=>{let i=0;return (...args)=>{assert.equal(args[2].windowsHide,true);assert.equal(args[2].env.GIT_OPTIONAL_LOCKS,'0');return i++===0?head:status}};
 const revision='a'.repeat(40);
 assert.deepEqual(readPersonaBuildIdentity({run:runFor({status:0,stdout:revision},{status:0,stdout:''})}),{revision,dirty:false,verified:true});
 assert.deepEqual(readPersonaBuildIdentity({run:runFor({status:0,stdout:revision},{status:0,stdout:' M private-file'})}),{revision,dirty:true,verified:false});
 assert.deepEqual(readPersonaBuildIdentity({run:runFor({status:1,stderr:'private path'},{})}),{revision:null,dirty:null,verified:false});
});
test('runtime distinguishes configured library, actual scores, legacy report and unindexed references',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'persona-runtime-'));
 try{
  const unconfigured=await inspectPersonaRuntime();assert.equal(unconfigured.cache,'NOT_CONFIGURED');
  await mkdir(join(cache,'about-me'));
  for(const f of FOLDERS){
   const dir=join(cache,'catalogs',f);await mkdir(dir,{recursive:true});
   await writeFile(join(dir,'persona-assets-v1.json'),JSON.stringify({kind:'persona-local-library-v1',assets:[{availability:'local',sourcePath:'private-example.jpg'}]}));
  }
  const score=JSON.stringify({model:'vision',rows:[{sha256:'a'.repeat(64),scores:{portrait:8,screen:2,stage:1,music:0,editorial:5},reason:'private reason'}]});
  const path=join(cache,'about-me','photo-scores.json');await writeFile(path,score);
  await writeFile(join(cache,'START-RESULT.json'),JSON.stringify({photoStatus:'PARTIAL',photoCount:261,shortlistCount:6}));
  const result=await inspectPersonaRuntime({cache});
  assert.equal(result.photos.scored,1);assert.equal(result.photos.legacyReportedCount,261);assert.equal(result.photos.selected,6);
  assert.equal(result.frameIndex.status,'MISSING');assert.equal(result.personal.total,1);
  assert.equal(result.publicationApproved,false);assert.ok(!JSON.stringify(result).includes('private'));
  assert.equal(await readFile(path,'utf8'),score);
  const now=Date.now();await writeFile(join(cache,'about-me','photo-progress.json'),JSON.stringify({state:'running',heartbeatAt:new Date(now-100000).toISOString()}));
  assert.equal((await inspectPersonaRuntime({cache,now})).photos.status,'STALE_HEARTBEAT');
  await writeFile(path,'{}');await rm(join(cache,'about-me','photo-progress.json'));
  assert.equal((await inspectPersonaRuntime({cache})).photos.status,'UNSUPPORTED_CHECKPOINT');
 }finally{await rm(cache,{recursive:true,force:true})}
});
