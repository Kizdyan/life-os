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
