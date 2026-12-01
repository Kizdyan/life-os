import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {searchCommonsImages,readCommonsImage} from './persona-carousel-backgrounds.mjs';
const bytes=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(2048),Buffer.from([255,217])]);
const page=(license='CC0')=>({title:'File:Fixture.jpg',imageinfo:[{url:'https://upload.wikimedia.org/fixture.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Fixture.jpg',width:1600,height:1100,mime:'image/jpeg',extmetadata:{LicenseShortName:{value:license},LicenseUrl:{value:'https://creativecommons.org/publicdomain/zero/1.0/'},Artist:{value:'<a>Test author</a>'},ImageDescription:{value:'Instrument photograph'}}}]});
test('browser transport accepts multiline Set-Cookie without forwarding cookies into Response',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-headers-'));
 try{const assets=await searchCommonsImages('fixture',{cache,env:{PERSONA_PUBLIC_SOURCE_TRANSPORT:'chromium'},browserFetch:async url=>({status:200,headers:{'set-cookie':'first=1\nsecond=2','content-type':url.includes('/w/api.php?')?'application/json':'image/jpeg'},bytes:url.includes('/w/api.php?')?Buffer.from(JSON.stringify({query:{pages:{1:page()}}})):bytes})});assert.equal(assets.length,1);assert.deepEqual((await readCommonsImage(cache,assets[0])).bytes,bytes)}finally{await rm(cache,{recursive:true,force:true})}
});
test('Commons supplied thumbnail host is allowlisted explicitly, arbitrary lookalikes are rejected',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-thumb-'));const p=page();p.imageinfo[0].thumburl='https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/fixture.jpg/1600px-fixture.jpg';p.imageinfo[0].thumbwidth=1600;p.imageinfo[0].thumbheight=1100;
 try{const assets=await searchCommonsImages('fixture',{cache,env:{PERSONA_PUBLIC_SOURCE_TRANSPORT:'chromium'},browserFetch:async(url,{hosts})=>{assert.ok(hosts.includes('thumb.wikimedia.org'));return {status:200,headers:{},bytes:url.includes('/w/api.php?')?Buffer.from(JSON.stringify({query:{pages:{1:p}}})):bytes}}});assert.equal(assets.length,1);assert.equal(assets[0].downloadUrl,p.imageinfo[0].thumburl);await readCommonsImage(cache,assets[0]);p.imageinfo[0].thumburl='https://thumb.wikimedia.org.attacker.invalid/a.jpg';assert.deepEqual(await searchCommonsImages('fixture',{cache,fetchImpl:async()=>Response.json({query:{pages:{1:p}}})}),[])}finally{await rm(cache,{recursive:true,force:true})}
});
test('license eligibility cannot admit off-topic search results or an empty-room brief',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-topic-'));let downloads=0,searches=0;const p=page();p.title='File:Ruton vacuum cleaner pic1.JPG';
 try{const assets=await searchCommonsImages('choir singers performance',{cache,fetchImpl:async url=>{if(!url.includes('/w/api.php?')){downloads++;return new Response(bytes)}searches++;return Response.json({query:{pages:{1:p}}})}});assert.deepEqual(assets,[]);assert.equal(downloads,0);assert.equal(searches,4);assert.deepEqual(await searchCommonsImages('cinematic warm lighting empty room interior',{cache,fetchImpl:async()=>{throw Error('Atmosphere-only query should return to local producer')}}),[]);p.title='File:Film Badge.jpg';assert.deepEqual(await searchCommonsImages('film director composer',{cache,fetchImpl:async url=>{assert.ok(url.includes('/w/api.php?'));return Response.json({query:{pages:{1:p}}})}}),[])}finally{await rm(cache,{recursive:true,force:true})}
});
test('bounded metadata search can pass irrelevant first results without exceeding four candidates',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-depth-'));const pages=Object.fromEntries(Array.from({length:12},(_,i)=>{const p=page();p.title=i<4?'File:Unrelated object '+i+'.jpg':'File:Choir '+i+'.jpg';return [i,p]}));
 try{const assets=await searchCommonsImages('choir',{cache,fetchImpl:async url=>url.includes('/w/api.php?')?Response.json({query:{pages}}):new Response(bytes)});assert.ok(assets.length>=1&&assets.length<=4)}finally{await rm(cache,{recursive:true,force:true})}
});
test('CC BY 4.0 retrieval is optional and requires complete attribution with canonical license',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-credit-'));const p=page('CC BY 4.0');p.imageinfo[0].extmetadata.LicenseUrl.value='https://creativecommons.org/licenses/by/4.0/';
 const fetchImpl=async url=>url.includes('/w/api.php?')?Response.json({query:{pages:{1:p}}}):new Response(bytes);
 try{assert.deepEqual(await searchCommonsImages('fixture',{cache,fetchImpl}),[]);const assets=await searchCommonsImages('fixture',{cache,fetchImpl,env:{PERSONA_CAROUSEL_ATTRIBUTION_IMAGES:'1'}});assert.equal(assets.length,1);assert.equal(assets[0].attributionRequired,true);assert.match(assets[0].attribution,/Test author/);assert.match(assets[0].attribution,/creativecommons.org/);await readCommonsImage(cache,assets[0]);p.imageinfo[0].extmetadata.LicenseUrl.value='https://untrusted.invalid/';assert.deepEqual(await searchCommonsImages('fixture',{cache,fetchImpl,env:{PERSONA_CAROUSEL_ATTRIBUTION_IMAGES:'1'}}),[])}finally{await rm(cache,{recursive:true,force:true})}
});
test('free Commons image source records exact bytes/provenance; cache rejects tampering',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'persona-commons-'));let calls=0;
 try{const assets=await searchCommonsImages('Fixture',{cache,fetchImpl:async(url,init)=>{calls++;assert.equal(init.redirect,'error');assert.ok(init.signal);return String(url).startsWith('https://commons.wikimedia.org/w/api.php?')?Response.json({query:{pages:{1:page(),2:page('CC BY-NC'),3:page('Unknown')}}}):new Response(bytes,{headers:{'Content-Type':'image/jpeg'}})}});
 assert.equal(assets.length,1);assert.equal(calls,2);assert.equal(assets[0].provider,'wikimedia-commons');assert.equal(assets[0].author,'Test author');assert.equal(assets[0].generated,false);assert.equal(assets[0].license,'CC0');assert.deepEqual((await readCommonsImage(cache,assets[0])).bytes,bytes);
 await writeFile(join(cache,assets[0].sha256+'.jpg'),'corrupt');await assert.rejects(readCommonsImage(cache,assets[0]),/hash|image/i);
 }finally{await rm(cache,{recursive:true,force:true})}
});
test('Commons source refuses unsafe URLs, missing licenses, redirect and oversized responses',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'persona-commons-'));
 try{let downloads=0;const bad=page();bad.imageinfo[0].url='http://127.0.0.1/private';assert.deepEqual(await searchCommonsImages('model query',{cache,fetchImpl:async()=>{downloads++;return Response.json({query:{pages:{1:bad,2:page('CC BY-SA')}}})}}),[]);assert.equal(downloads,4);
 await assert.rejects(searchCommonsImages('',{cache}),/query/i);
 await assert.rejects(searchCommonsImages('model query',{cache,fetchImpl:async()=>new Response('x',{status:503})}),/HTTP/);
 await assert.rejects(searchCommonsImages('model query',{cache,fetchImpl:async()=>new Response('x',{headers:{'Content-Length':'9000000'}})}),/large/);
 }finally{await rm(cache,{recursive:true,force:true})}
});

test('Commons search relaxes only generic photographic modifiers after an empty result',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-query-')),queries=[];
 try{await searchCommonsImages('Fixture instrument close up',{cache,fetchImpl:async(url)=>{queries.push(new URL(url).searchParams.get('gsrsearch'));return Response.json({batchcomplete:''})}});assert.deepEqual(queries,['intitle:fixture filetype:bitmap hastemplate:PD-USGov','intitle:fixture filetype:bitmap hastemplate:cc-zero']);}finally{await rm(cache,{recursive:true,force:true})}
});

test('image source network failure is explicit and never reaches a paid fallback',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-offline-'));
 try{await assert.rejects(searchCommonsImages('Model query',{cache,fetchImpl:async()=>{throw Error('socket unavailable')}}),e=>e.code==='COMMONS_SOURCE_UNAVAILABLE');}finally{await rm(cache,{recursive:true,force:true})}
});

test('browser source request policy checks every redirect hop and refuses private/unlisted hosts',async()=>{
 const {browserSourceRequestPolicy}=await import('./persona-carousel-backgrounds.mjs'),state={hosts:['www.carterburwell.com'],documents:0};
 assert.equal(browserSourceRequestPolicy(state,{url:'https://www.carterburwell.com/projects/',resourceType:'Document'}),true);
 assert.equal(browserSourceRequestPolicy(state,{url:'http://127.0.0.1/private',resourceType:'Document',redirectedRequestId:'first'}),false);
 assert.equal(browserSourceRequestPolicy(state,{url:'https://unlisted.example/',resourceType:'Document',redirectedRequestId:'first'}),false);
 assert.equal(browserSourceRequestPolicy(state,{url:'https://www.carterburwell.com/next/',resourceType:'Document',redirectedRequestId:'first'}),true);
 assert.equal(browserSourceRequestPolicy(state,{url:'https://www.carterburwell.com/final/',resourceType:'Document',redirectedRequestId:'second'}),true);
 assert.equal(browserSourceRequestPolicy(state,{url:'https://www.carterburwell.com/too-many/',resourceType:'Document',redirectedRequestId:'third'}),false);
 assert.equal(browserSourceRequestPolicy({hosts:state.hosts,documents:0},{url:'https://www.carterburwell.com/script.js',resourceType:'Script'}),false);
});
