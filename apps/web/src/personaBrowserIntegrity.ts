import {personaWorkerUrl} from './personaWorkerUrl';
/** getRandomValues is available on LAN HTTP, unlike randomUUID. */
export function personaRandomUUID():string{
 if(typeof globalThis.crypto?.randomUUID==='function')return crypto.randomUUID();
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes).map(b=>b.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');
}
/** LAN HTTP lacks SubtleCrypto. Hash through the paired local Worker instead;
 * never skip verification or send media to an external provider. */
export async function personaSha256(input:ArrayBuffer|Uint8Array):Promise<string>{
 const bytes=new Uint8Array(input instanceof Uint8Array?input:new Uint8Array(input));
 if(globalThis.crypto?.subtle){const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,'0')).join('')}
 const signal=AbortSignal.timeout(15000);
 const health=await fetch(personaWorkerUrl+'/health',{signal}).then(r=>{if(!r.ok)throw Error('Для проверки файлов подключите локальный Worker');return r.json()});
 if(health.service!=='persona-media-worker'||typeof health.token!=='string')throw Error('Worker для проверки файлов не подтверждён');
 const response=await fetch(personaWorkerUrl+'/integrity/sha256',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Persona-Worker-Token':health.token},body:bytes.buffer,signal});
 if(!response.ok)throw Error('Не удалось проверить контрольную сумму файла');
 const result=await response.json();if(!/^[a-f0-9]{64}$/.test(result.sha256)||result.bytes!==bytes.byteLength)throw Error('Некорректный ответ проверки файла');return result.sha256;
}
