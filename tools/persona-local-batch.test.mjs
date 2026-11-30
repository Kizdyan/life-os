import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runBatch,prepareAutonomousCarouselJob} from './persona-local-batch.mjs';
const task=(id,status,dependsOn=[],file='tools/persona-evidence.test.mjs')=>({id,status,dependsOn,priority:'P0',kind:'engineering',title:id,acceptance:'Local test PASS',execution:{type:'node-test',file}});
test('batch runs two real dependent tests and journals each',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-batch-'));
 try{
  const input=join(dir,'board.json');
  await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('A','READY'),task('B','QUEUED',['A'])]}));
  const result=await runBatch({input,output:join(dir,'out'),maxTasks:2});
  assert.equal(result.status,'COMPLETED_WITHIN_LIMIT',JSON.stringify(result));
  assert.deepEqual(result.results.map(x=>x.id),['A','B']);
  const board=JSON.parse(await readFile(input,'utf8'));
  assert.deepEqual(board.tasks.map(x=>x.status),['DONE','DONE']);
  assert.equal(board.revision,5);
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('batch refuses unsupported runnable tasks before modifying board',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-batch-deny-'));
 try{
  const input=join(dir,'board.json');
  await writeFile(input,JSON.stringify({schemaVersion:1,revision:0,tasks:[task('A','READY',[],'/tmp/untrusted.sh')]}));
  await assert.rejects(runBatch({input,output:join(dir,'out')}),/allowlisted/);
  assert.equal(JSON.parse(await readFile(input,'utf8')).revision,0);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('new date prepares the existing queue without creative input and preserves completed tasks',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'persona-date-job-'));
 try{const job=await prepareAutonomousCarouselJob({directory:dir,publicationDate:'2026-12-01'}),context=JSON.parse(await readFile(join(job.contextRoot,'carousel.json'),'utf8'));assert.deepEqual(context,{workflow:'autonomous-production',publicationDate:'2026-12-01'});
 const shared=join(dir,'shared-handoff'),other=await prepareAutonomousCarouselJob({directory:join(dir,'another'),publicationDate:'2026-12-02',handoffRoot:shared});assert.equal(other.output,shared);assert.equal((await prepareAutonomousCarouselJob({directory:dir,publicationDate:'2026-12-01',handoffRoot:shared})).output,shared);
 const board=JSON.parse(await readFile(job.input,'utf8'));board.tasks[0].status='DONE';await writeFile(job.input,JSON.stringify(board));const before=await readFile(job.input,'utf8');await prepareAutonomousCarouselJob({directory:dir,publicationDate:'2026-12-01'});assert.equal(await readFile(job.input,'utf8'),before);
 await assert.rejects(prepareAutonomousCarouselJob({directory:dir,publicationDate:'2026-12-02'}),/differs/);assert.equal(await readFile(job.input,'utf8'),before);
 await assert.rejects(prepareAutonomousCarouselJob({directory:dir,publicationDate:'2026-02-31'}),/date/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('five-workday reserve prepares only existing independent date jobs and preserves DONE',async()=>{
 const {prepareAutonomousCarouselReserve}=await import('./persona-local-batch.mjs'),dir=await mkdtemp(join(tmpdir(),'persona-reserve-'));
 try{const jobs=await prepareAutonomousCarouselReserve({directory:dir,startDate:'2026-12-02',days:5,handoffRoot:join(dir,'run')});assert.deepEqual(jobs.map(j=>j.publicationDate),['2026-12-02','2026-12-03','2026-12-04','2026-12-07','2026-12-08']);const b=JSON.parse(await readFile(jobs[0].input,'utf8'));b.tasks[0].status='DONE';await writeFile(jobs[0].input,JSON.stringify(b));const old=await readFile(jobs[0].input,'utf8');await prepareAutonomousCarouselReserve({directory:dir,startDate:'2026-12-02',days:5,handoffRoot:join(dir,'run')});assert.equal(await readFile(jobs[0].input,'utf8'),old);assert.deepEqual(JSON.parse(await readFile(join(jobs[1].contextRoot,'carousel.json'),'utf8')),{workflow:'autonomous-production',publicationDate:'2026-12-03'});await assert.rejects(prepareAutonomousCarouselReserve({directory:dir,startDate:'2026-02-31',days:5}),/date/);await assert.rejects(prepareAutonomousCarouselReserve({directory:dir,startDate:'2026-12-02',days:6}),/reserve/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('reserve delegates sequentially to the same night batch, changes date context and stops on resources',async()=>{
 const {runAutonomousCarouselReserve}=await import('./persona-local-batch.mjs'),dir=await mkdtemp(join(tmpdir(),'persona-reserve-run-')),seen=[];let active=0;
 try{const previous=process.env.PERSONA_NIGHT_CONTEXT_DIR;const result=await runAutonomousCarouselReserve({directory:dir,startDate:'2026-12-02',days:5,handoffRoot:join(dir,'run'),maxDurationMs:60000,runJob:async options=>{active++;assert.equal(active,1);const c=JSON.parse(await readFile(join(process.env.PERSONA_NIGHT_CONTEXT_DIR,'carousel.json'),'utf8'));seen.push(c.publicationDate);assert.equal(options.maxTasks,1);assert.ok(options.maxDurationMs<=60000);active--;return {status:seen.length===2?'RESOURCE_BLOCKED':'FINISHED',results:[{status:'BLOCKED'}]}}});assert.deepEqual(seen,['2026-12-02','2026-12-03']);assert.equal(result.status,'RESOURCE_BLOCKED');assert.equal(process.env.PERSONA_NIGHT_CONTEXT_DIR,previous);assert.equal(result.publicationApproved,false);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('finished controllers with BLOCKED dates never become a ready reserve; DONE without export is rejected',async()=>{
 const {runAutonomousCarouselReserve,carouselReserveEvidence}=await import('./persona-local-batch.mjs'),dir=await mkdtemp(join(tmpdir(),'persona-reserve-blocked-'));
 try{const result=await runAutonomousCarouselReserve({directory:dir,startDate:'2026-12-02',days:2,runJob:async options=>{const b=JSON.parse(await readFile(options.input,'utf8'));b.tasks[0].status='BLOCKED';await writeFile(options.input,JSON.stringify(b));return {status:'FINISHED',results:[{status:'BLOCKED'}]}}});assert.equal(result.status,'NEEDS_REVIEW');assert.equal(result.readyCount,0);assert.ok(result.jobs.every(j=>!j.production.ready&&j.production.status==='BLOCKED'));
 const job=await prepareAutonomousCarouselJob({directory:join(dir,'2026-12-04'),publicationDate:'2026-12-04'}),b=JSON.parse(await readFile(job.input,'utf8'));b.tasks[0].status='DONE';await writeFile(job.input,JSON.stringify(b));assert.equal((await carouselReserveEvidence(job)).status,'EVIDENCE_MISSING');
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('a finished image-source failure preserves the blocked date and continues independent dates',async()=>{
 const {runAutonomousCarouselReserve}=await import('./persona-local-batch.mjs'),dir=await mkdtemp(join(tmpdir(),'reserve-source-offline-'));let calls=0;
 try{const result=await runAutonomousCarouselReserve({directory:dir,startDate:'2026-12-02',days:2,runJob:async options=>{calls++;const b=JSON.parse(await readFile(options.input,'utf8'));b.tasks[0].status='BLOCKED';await writeFile(options.input,JSON.stringify(b));throw Object.assign(Error('Public source unavailable'),{code:'COMMONS_SOURCE_UNAVAILABLE'})}});assert.equal(calls,2);assert.equal(result.status,'NEEDS_REVIEW');assert.equal(result.readyCount,0);assert.equal(result.jobs.length,2);assert.ok(result.jobs.every(j=>j.controllerStatus==='PUBLICATION_BLOCKED'));
 }finally{await rm(dir,{recursive:true,force:true})}
});
