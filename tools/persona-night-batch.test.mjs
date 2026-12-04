import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as batch from './persona-local-batch.mjs';
const task=(id,status='READY',execution={type:'node-test',file:'tools/persona-evidence.test.mjs'})=>({id,status,dependsOn:[],priority:'P0',kind:'engineering',title:id,acceptance:'Actual local evidence, no creative approval',...(execution?{execution}:{})});
const good={availableRamBytes:8*1024**3,systemDiskFreeBytes:3*1024**3,workingDiskFreeBytes:30*1024**3,loadedHeavyModels:0};
test('a stopped-task continuation cannot broaden into a batch or omit its checkpoint',async()=>{
 await assert.rejects(batch.runNightBatch({resumeStoppedTaskId:'ONE',maxTasks:2,resumeFrom:'/saved'}),/one checkpoint/);
 await assert.rejects(batch.runNightBatch({resumeStoppedTaskId:'ONE',maxTasks:1}),/one checkpoint/);
});
test('night resource guard refuses full system disk and concurrent heavy models',()=>{
 assert.equal(typeof batch.nightResourceGuard,'function');
 assert.equal(batch.nightResourceGuard(good).status,'PASS');
 assert.ok(batch.nightResourceGuard({...good,systemDiskFreeBytes:300*1024**2}).reasons.includes('SYSTEM_DISK_LOW'));
 assert.ok(batch.nightResourceGuard({...good,loadedHeavyModels:2}).reasons.includes('MULTIPLE_HEAVY_MODELS'));
 assert.equal(batch.nightResourceGuard({...good,availableRamBytes:NaN}).status,'BLOCKED');
});
test('interrupted task is retained for inspection, not silently repeated',async()=>{
 assert.equal(typeof batch.recoverNightTasks,'function');
 const dir=await mkdtemp(join(tmpdir(),'night-recovery-')),input=join(dir,'board.json');
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('RUN','RUNNING'),task('SAFE')]}));
 await batch.recoverNightTasks({input});
 const board=JSON.parse(await readFile(input,'utf8'));
 assert.equal(board.tasks[0].status,'BLOCKED');assert.equal(board.tasks[1].status,'READY');assert.equal(board.history[0].to,'BLOCKED');
});
test('night adapter uses existing board, continues past missing capability and never reruns DONE',async()=>{
 assert.equal(typeof batch.runNightBatch,'function');
 const dir=await mkdtemp(join(tmpdir(),'night-real-')),input=join(dir,'board.json');
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('A','READY',null),task('B')]}));
 const result=await batch.runNightBatch({input,output:join(dir,'night'),maxTasks:3,resourceProbe:async()=>good});
 assert.equal(result.status,'FINISHED');
 const board=JSON.parse(await readFile(input,'utf8'));assert.deepEqual(board.tasks.map(t=>t.status),['BLOCKED','DONE']);
 const again=await batch.runNightBatch({input,output:join(dir,'night'),maxTasks:3,resourceProbe:async()=>good});
 assert.equal(again.executed,0);assert.equal(again.publicationApproved,false);
});
test('unsafe resources stop before changing the board',async()=>{
 assert.equal(typeof batch.runNightBatch,'function');
 const dir=await mkdtemp(join(tmpdir(),'night-resource-')),input=join(dir,'board.json');
 const raw=JSON.stringify({schemaVersion:1,revision:0,tasks:[task('A')]});await writeFile(input,raw);
 const r=await batch.runNightBatch({input,output:join(dir,'out'),resourceProbe:async()=>({...good,availableRamBytes:1})});
 assert.equal(r.status,'RESOURCE_BLOCKED');assert.equal(await readFile(input,'utf8'),raw);
});
test('safe stop marker finishes without touching a ready task',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'night-stop-')),input=join(dir,'board.json'),output=join(dir,'night');
 const {mkdir}=await import('node:fs/promises');await mkdir(output);
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('A')]}));
 await writeFile(join(output,'STOP'),JSON.stringify({kind:'persona-night-stop-v1',requested:true}));
 const r=await batch.runNightBatch({input,output,resourceProbe:async()=>good});assert.equal(r.status,'STOPPED');assert.equal(r.executed,0);
 assert.equal(JSON.parse(await readFile(input,'utf8')).revision,0);
});
test('native night status accepts ISO dates under permitted installed Windows PowerShell versions',{skip:process.platform!=='win32'},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'night-native-status-'));
 await writeFile(join(dir,'night-state.json'),JSON.stringify({kind:'EXISTING_LOCAL_BATCH_NIGHT',status:'FINISHED',executed:0,results:[],heartbeatAt:new Date().toISOString()}));
 let checked=0;
 for(const shell of ['powershell.exe','pwsh']){
  const found=spawnSync(shell,['-NoProfile','-Command','$PSVersionTable.PSVersion.ToString()'],{encoding:'utf8',windowsHide:true,timeout:15000});if(found.error?.code==='ENOENT')continue;
  assert.equal(found.status,0,found.stderr);
  const r=spawnSync(shell,['-NoProfile','-File',fileURLToPath(new URL('../night-status.ps1',import.meta.url)),'-StateRoot',dir],{encoding:'utf8',windowsHide:true,timeout:15000});
  if(r.status!==0&&/FullyQualifiedErrorId\s*:\s*UnauthorizedAccess/.test(r.stderr??'')){t.diagnostic(shell+': unsigned script execution blocked by existing Windows policy; no bypass or policy change');continue}
  assert.equal(r.status,0,r.stderr);const status=JSON.parse(r.stdout);assert.equal(status.status,'FINISHED');assert.equal(status.stale,false);assert.ok(status.heartbeatAgeSeconds>=0);checked++;
 }
 if(!checked)t.skip('Installed shells deny unsigned files; actual authorized-host check is recorded separately, Node CLI remains available');
});

test('infrastructure failure records a failed night checkpoint instead of stale RUNNING',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'night-failure-')),input=join(dir,'board.json'),output=join(dir,'night');
 const {mkdir}=await import('node:fs/promises');await mkdir(output);
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('A')]}));
 await writeFile(join(output,'STOP'),'{"kind":"invalid"}');
 await assert.rejects(batch.runNightBatch({input,output,resourceProbe:async()=>good}),/Invalid stop marker/);
 const saved=JSON.parse(await readFile(join(output,'night-state.json'),'utf8'));
 assert.equal(saved.status,'FAILED');assert.match(saved.error,/Invalid stop marker/);assert.equal(saved.publicationApproved,false);
 assert.equal(JSON.parse(await readFile(input,'utf8')).revision,0);
});

test('explicit checkpoint continuation is bounded to one task',async()=>{await assert.rejects(batch.runNightBatch({input:'unused',output:'unused',maxTasks:2,resumeFrom:'saved'}),/exactly one task/)});

test('busy production slot wait is bounded and never modifies a queued task',async()=>{
 const {lockProductionSchedule}=await import('./persona_orchestrator.mjs'),{mkdir,unlink}=await import('node:fs/promises'),dir=await mkdtemp(join(tmpdir(),'night-slot-')),input=join(dir,'board.json'),output=join(dir,'run');await mkdir(output);const raw=JSON.stringify({schemaVersion:1,revision:0,tasks:[task('WAIT')]});await writeFile(input,raw);const lockFile=join(output,'.night.lock'),handle=await lockProductionSchedule(lockFile);
 try{const start=Date.now();await assert.rejects(batch.runNightBatch({input,output,maxTasks:1,waitForSlotMs:50,resourceProbe:async()=>{throw Error('Must not start while busy')}}),/locked/);assert.ok(Date.now()-start>=40);assert.equal(await readFile(input,'utf8'),raw)}finally{await handle.close();await unlink(lockFile)}
});


test('job state is retained per board when sequential jobs share the export root',async()=>{
 const {mkdir}=await import('node:fs/promises'),dir=await mkdtemp(join(tmpdir(),'night-isolated-')),out=join(dir,'shared');
 const states=[];for(const name of ['first','second']){const folder=join(dir,name);await mkdir(folder);const input=join(folder,'board.json');await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task(name)]}));states.push(await batch.runNightBatch({input,output:out,maxTasks:1,resourceProbe:async()=>good}));const saved=JSON.parse(await readFile(input+'.night-state.json','utf8'));assert.equal(saved.runId,states.at(-1).runId);assert.equal(saved.status,'FINISHED')}
 assert.notEqual(states[0].runId,states[1].runId);assert.equal(JSON.parse(await readFile(join(dir,'first/board.json.night-state.json'),'utf8')).runId,states[0].runId);
});

test('Windows state rename contention retries without losing the original result',async()=>{
 const {rename}=await import('node:fs/promises'),dir=await mkdtemp(join(tmpdir(),'night-atomic-')),file=join(dir,'state.json');let attempts=0;
 await batch.saveNight(file,{status:'FAILED',error:'Original editor rejection'},{sleep:async()=>{},renameFile:async(...args)=>{attempts++;if(attempts<3)throw Object.assign(Error('Windows reader busy'),{code:'EPERM'});return rename(...args)}});assert.equal(attempts,3);assert.equal(JSON.parse(await readFile(file,'utf8')).error,'Original editor rejection');
});


test('recovery refuses to rewrite a live job lease',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'night-live-')),input=join(dir,'board.json');const raw=JSON.stringify({schemaVersion:1,revision:0,tasks:[task('LIVE','RUNNING')]});await writeFile(input,raw);await writeFile(input+'.night-state.json',JSON.stringify({status:'RUNNING',pid:process.pid}));await assert.rejects(batch.recoverNightTasks({input}),/live job/);assert.equal(await readFile(input,'utf8'),raw);const lease=await readFile(input+'.night-state.json','utf8');await assert.rejects(batch.runNightBatch({input,output:join(dir,'other-output'),resourceProbe:async()=>good}),/live job/);assert.equal(await readFile(input+'.night-state.json','utf8'),lease);
});

test('dead process recovery archives its lease and records INTERRUPTED instead of stale RUNNING',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'night-dead-')),input=join(dir,'board.json');
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('INTERRUPTED','RUNNING')]}));
 const lease={kind:'EXISTING_LOCAL_BATCH_NIGHT',status:'RUNNING',pid:2147483646,runId:'retained-run',active:{taskId:'INTERRUPTED',directory:'saved-evidence'},publicationApproved:false};
 await writeFile(input+'.night-state.json',JSON.stringify(lease));await batch.recoverNightTasks({input});
 const state=JSON.parse(await readFile(input+'.night-state.json','utf8'));assert.equal(state.status,'INTERRUPTED');assert.equal(state.runId,lease.runId);assert.equal(state.active.directory,'saved-evidence');assert.equal(state.publicationApproved,false);
 assert.deepEqual(JSON.parse(await readFile(state.previousStateArchive,'utf8')),lease);
 assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'BLOCKED');
});

test('actual terminated batch resumes its stale locks without duplicate model work or losing evidence',async()=>{
 const {spawn}=await import('node:child_process');const {once}=await import('node:events');
 const dir=await mkdtemp(join(tmpdir(),'night-kill-')),input=join(dir,'board.json'),output=join(dir,'run');
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('REAL-LOCAL-TEST')]}));
 const code=`import {runNightBatch} from ${JSON.stringify(new URL('./persona-local-batch.mjs',import.meta.url).href)};let n=0;await runNightBatch({input:process.argv[1],output:process.argv[2],maxTasks:1,resourceProbe:()=>++n===1?${JSON.stringify(good)}:new Promise(()=>{})});`;
 const child=spawn(process.execPath,['--input-type=module','-e',code,input,output],{windowsHide:true,stdio:'ignore'});const ended=once(child,'exit');
 try{let lease;for(let i=0;i<100;i++){try{lease=JSON.parse(await readFile(input+'.night-state.json','utf8'))}catch{}if(lease?.status==='RUNNING')break;await new Promise(r=>setTimeout(r,20))}assert.equal(lease?.pid,child.pid);child.kill();await ended;
 await batch.recoverNightTasks({input});const interrupted=JSON.parse(await readFile(input+'.night-state.json','utf8'));assert.equal(interrupted.status,'INTERRUPTED');assert.equal(interrupted.runId,lease.runId);
 const result=await batch.runNightBatch({input,output,maxTasks:1,resourceProbe:async()=>good});assert.equal(result.status,'FINISHED');assert.equal(result.executed,1);assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'DONE');assert.equal(JSON.parse(await readFile(interrupted.previousStateArchive,'utf8')).pid,child.pid);
 }finally{child.kill()}
});

test('same board cannot enter through another output while its first controller awaits resources',async()=>{
 const {mkdir}=await import('node:fs/promises');const dir=await mkdtemp(join(tmpdir(),'night-race-')),input=join(dir,'board.json'),out=join(dir,'first');await mkdir(out);
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('SINGLE')]}));await writeFile(join(out,'STOP'),JSON.stringify({kind:'persona-night-stop-v1',requested:true}));let entered,release;const waiting=new Promise(r=>entered=r),gate=new Promise(r=>release=r);
 const first=batch.runNightBatch({input,output:out,maxTasks:1,resourceProbe:async()=>{entered();await gate;return good}});await waiting;
 try{await assert.rejects(batch.runNightBatch({input,output:join(dir,'second'),resourceProbe:async()=>{throw Error('Duplicate controller entered')}}),/locked/)}finally{release();await first}
 assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'READY');
});

test('resource refusal or probe error cannot erase an unarchived dead job lease',async()=>{
 for(const throwing of [false,true]){
 const {readdir}=await import('node:fs/promises'),dir=await mkdtemp(join(tmpdir(),'night-dead-resource-')),input=join(dir,'board.json');
 await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('DEAD','RUNNING')]}));const old={status:'RUNNING',pid:2147483646,runId:'old-real-evidence',active:{directory:'saved'}};await writeFile(input+'.night-state.json',JSON.stringify(old));
 const run=batch.runNightBatch({input,output:join(dir,'out'),resourceProbe:async()=>{if(throwing)throw Error('Probe unavailable');return {...good,availableRamBytes:1}}});
 if(throwing)await assert.rejects(run,/Probe unavailable/);else assert.equal((await run).status,'RESOURCE_BLOCKED');
 const archives=(await readdir(dir)).filter(n=>n.includes('.interrupted-'));assert.equal(archives.length,1);assert.deepEqual(JSON.parse(await readFile(join(dir,archives[0]),'utf8')),old);assert.equal(JSON.parse(await readFile(input,'utf8')).tasks[0].status,'BLOCKED');
 }
});
