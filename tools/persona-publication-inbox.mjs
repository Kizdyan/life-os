/** Immutable connector handoff artifacts, not publication receipts or approvals. */
import {mkdir,readdir,readFile,writeFile,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const FIELDS={instagram:['IGPO06','IGPO28','IGPO14','IGPO13','IGPO08','IGPO27','IGPO15','IGPO29'],tiktok:['TKPO03','TKPO07','TKPO11','TKPO08','TKPO09','TKPO10']};
export function validateObservationPacket(p){
 if(!p||p.version!==1||p.provider!=='metricool'||!Object.hasOwn(FIELDS,p.platform)||!['carousel','photo','reel'].includes(p.format)||typeof p.observedAt!=='string'||!/T.*(?:Z|[+-]\d\d:\d\d)$/.test(p.observedAt)||!Number.isFinite(Date.parse(p.observedAt))||JSON.stringify(p.fields)!==JSON.stringify(FIELDS[p.platform])||!Array.isArray(p.response?.rows)||p.response.rows.length>1000)throw Error('Invalid scoped observation packet');
 if(p.response.rows.length===0)throw Error('DATA_UNAVAILABLE: no observations, not zero metrics');
 for(const row of p.response.rows){
  if(!Array.isArray(row)||row.length!==p.fields.length||typeof row[0]!=='string')throw Error('Invalid observation row');
  const u=new URL(row[0]);if(u.protocol!=='https:'||u.username||u.password||!['www.'+p.platform+'.com',p.platform+'.com'].includes(u.hostname))throw Error('Invalid observation identity');
  if(!new RegExp(p.platform==='instagram'?'^/(p|reel)/[A-Za-z0-9_-]{3,80}/?$':'^/@[A-Za-z0-9_.-]{1,80}/(photo|video)/\\d{5,30}/?$').test(u.pathname))throw Error('Invalid observation identity');
  for(const n of row.slice(1)){if(n===null||n==='')continue;if(!['number','string'].includes(typeof n)||!/^\d+(?:\.0+)?$/.test(String(n).trim())||!Number.isSafeInteger(Number(n)))throw Error('Invalid observation metric')}
 }
 return p;
}
export async function storeObservationPacket(root,packet){
 validateObservationPacket(packet);const data=JSON.stringify(packet);if(Buffer.byteLength(data)>2*1024*1024)throw Error('Observation packet too large');
 const dir=join(root,'publication-observations');await mkdir(dir,{recursive:true});
 const id=createHash('sha256').update(data).digest('hex'),path=join(dir,id+'.json');
 const names=await readdir(dir);if(names.length>=180&&!names.includes(id+'.json'))throw Error('Observation inbox needs archival; no data removed');
 try{await writeFile(path,data,{flag:'wx'});return {id,reused:false}}catch(e){if(e.code!=='EEXIST')throw e;if(await readFile(path,'utf8')!==data)throw Error('Observation receipt conflict');return {id,reused:true}}
}
export async function readObservationPackets(root){
 const dir=join(root,'publication-observations');let names;try{names=await readdir(dir)}catch(e){if(e.code==='ENOENT')return [];throw e}
 if(names.length>180)throw Error('Observation inbox needs archival; no data removed');
 const rows=[];let total=0;for(const name of names.filter(n=>/^[a-f0-9]{64}\.json$/.test(n)).sort()){
  const path=join(dir,name),s=await lstat(path);if(!s.isFile()||s.size>2*1024*1024)throw Error('Invalid observation artifact');
  total+=s.size;if(total>8*1024*1024)throw Error('Observation inbox needs archival; no data removed');
  const data=await readFile(path,'utf8');if(createHash('sha256').update(data).digest('hex')+'.json'!==name)throw Error('Observation artifact changed');rows.push(validateObservationPacket(JSON.parse(data)));
 }
 if(rows.length>180)throw Error('Observation inbox needs archival; no data removed');return rows;
}
