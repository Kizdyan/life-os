import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {searchCommonsImages,readCommonsImage} from './persona-carousel-backgrounds.mjs';
const bytes=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(2048),Buffer.from([255,217])]);
const page=(license='CC0')=>({title:'File:Fixture.jpg',imageinfo:[{url:'https://upload.wikimedia.org/fixture.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Fixture.jpg',width:1600,height:1100,mime:'image/jpeg',extmetadata:{LicenseShortName:{value:license},LicenseUrl:{value:'https://creativecommons.org/publicdomain/zero/1.0/'},Artist:{value:'<a>Test author</a>'},ImageDescription:{value:'Instrument photograph'}}}]});
test('free Commons image source records exact bytes/provenance; cache rejects tampering',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'persona-commons-'));let calls=0;
 try{const assets=await searchCommonsImages('model chosen subject',{cache,fetchImpl:async(url,init)=>{calls++;assert.equal(init.redirect,'error');assert.ok(init.signal);return String(url).startsWith('https://commons.wikimedia.org/w/api.php?')?Response.json({query:{pages:{1:page(),2:page('CC BY-NC'),3:page('Unknown')}}}):new Response(bytes,{headers:{'Content-Type':'image/jpeg'}})}});
 assert.equal(assets.length,1);assert.equal(calls,2);assert.equal(assets[0].provider,'wikimedia-commons');assert.equal(assets[0].author,'Test author');assert.equal(assets[0].generated,false);assert.equal(assets[0].license,'CC0');assert.deepEqual((await readCommonsImage(cache,assets[0])).bytes,bytes);
 await writeFile(join(cache,assets[0].sha256+'.jpg'),'corrupt');await assert.rejects(readCommonsImage(cache,assets[0]),/hash|image/i);
 }finally{await rm(cache,{recursive:true,force:true})}
});
test('Commons source refuses unsafe URLs, missing licenses, redirect and oversized responses',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'persona-commons-'));
 try{let downloads=0;const bad=page();bad.imageinfo[0].url='http://127.0.0.1/private';assert.deepEqual(await searchCommonsImages('model query',{cache,fetchImpl:async()=>{downloads++;return Response.json({query:{pages:{1:bad,2:page('CC BY-SA')}}})}}),[]);assert.equal(downloads,2);
 await assert.rejects(searchCommonsImages('',{cache}),/query/i);
 await assert.rejects(searchCommonsImages('model query',{cache,fetchImpl:async()=>new Response('x',{status:503})}),/HTTP/);
 await assert.rejects(searchCommonsImages('model query',{cache,fetchImpl:async()=>new Response('x',{headers:{'Content-Length':'9000000'}})}),/large/);
 }finally{await rm(cache,{recursive:true,force:true})}
});

test('Commons search relaxes only generic photographic modifiers after an empty result',async()=>{
 const cache=await mkdtemp(join(tmpdir(),'commons-query-')),queries=[];
 try{await searchCommonsImages('Fixture instrument close up',{cache,fetchImpl:async(url)=>{queries.push(new URL(url).searchParams.get('gsrsearch'));return Response.json({batchcomplete:''})}});assert.deepEqual(queries,['Fixture instrument close up hastemplate:cc-zero','Fixture hastemplate:cc-zero','Fixture instrument close up','Fixture']);}finally{await rm(cache,{recursive:true,force:true})}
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
