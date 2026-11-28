import {request} from 'node:http';
import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';import {createPersonaMediaWorker} from './persona-media-worker.mjs';
test('phone access requires explicit pairing, protects health token and preserves source gates',async()=>{
 const root=await mkdtemp(join(tmpdir(),'phone-'));const frontend=(_q,r)=>r.writeHead(200).end('Persona');
 const w=createPersonaMediaWorker({port:0,outputRoot:root,apiEnv:{},frontend,phoneAddress:'192.168.1.25'});const port=await w.start();const base='http://127.0.0.1:'+port,headers={Host:'192.168.1.25:'+port};
 const call=(url,init={})=>new Promise((ok,bad)=>{const req=request(url,{method:init.method,headers:init.headers},res=>{const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>ok({status:res.statusCode,text:async()=>Buffer.concat(chunks).toString(),json:async()=>JSON.parse(Buffer.concat(chunks)),headers:{get:k=>Array.isArray(res.headers[k])?res.headers[k][0]:res.headers[k]}}))});req.on('error',bad);req.end(init.body)});
 try{
  const denied=await call(base+'/persona-worker/health',{headers});assert.equal(denied.status,401);assert.ok(!(await denied.text()).includes(w.token));
  assert.equal((await call(base+'/persona-pair?code=wrong',{headers})).status,403);
  const link=new URL(w.phonePairUrl()),pair=await call(base+link.pathname+link.search,{headers,redirect:'manual'});assert.equal(pair.status,303);const cookie=pair.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/SameSite=Strict/);
  const allowed={...headers,Cookie:cookie.split(';')[0]};const health=await call(base+'/persona-worker/health',{headers:allowed}).then(r=>r.json());assert.equal(health.token,w.token);
  assert.equal((await call(base+'/persona-worker/editorial-production',{headers:{...allowed,'X-Persona-Worker-Token':w.token}})).status,200);
  const hashed=await call(base+'/persona-worker/integrity/sha256',{method:'POST',headers:{...allowed,'X-Persona-Worker-Token':w.token,'Content-Type':'application/octet-stream'},body:'abc'}).then(r=>r.json());
  assert.deepEqual(hashed,{sha256:'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',bytes:3});
  assert.equal((await call(base+'/persona-worker/integrity/sha256',{method:'POST',headers:allowed,body:'abc'})).status,401);
  assert.equal((await call(base+'/persona-worker/publication-observations',{method:'POST',headers:{...allowed,Origin:'https://evil.example','X-Persona-Worker-Token':w.token,'Content-Type':'application/json'},body:'{}'})).status,403);
 }finally{await new Promise(done=>w.server.close(done));await rm(root,{recursive:true,force:true})}
});
test('public address or standalone Worker cannot expose phone mode',()=>{for(const phoneAddress of ['8.8.8.8','127.0.0.1','192.168.1.999'])assert.throws(()=>createPersonaMediaWorker({port:0,outputRoot:tmpdir(),phoneAddress,frontend:()=>{}}));assert.throws(()=>createPersonaMediaWorker({port:0,outputRoot:tmpdir(),phoneAddress:'192.168.1.25'}))});

