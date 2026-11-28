import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from 'node:http';
import {indexReferences,retrieveReferenceFrames,validateFrameFeatures,describeReferenceFrame,referenceProviderOptions} from './persona-reference-intelligence.mjs';
import {FOLDERS} from './persona-yandex-library.mjs';
const feature={dimension:'typography',status:'observed',observation:'Классическая типографика',application:'Крупный заголовок'};
const opinion={features:[feature],tags:['типографика','заголовок']};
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
 const server=createServer((req,res)=>{const chunks=[];req.on('data',b=>chunks.push(b));req.on('end',()=>{requestBody=JSON.parse(Buffer.concat(chunks));res.end(JSON.stringify({message:{content:JSON.stringify(opinion)}}))})});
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
