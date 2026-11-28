import {personaRandomUUID} from './personaBrowserIntegrity';
import React,{useEffect,useState} from 'react';
import {loadPersonaProjects} from './personaProjectStore';
import {loadEditorialStore} from './personaEditorialModel';
import PersonaWeeklyContentCalendar from './PersonaWeeklyContentCalendar.tsx';
import PersonaEditorialCalendar from './PersonaEditorialCalendar';
import {loadPublicationAnalytics,importPublicationAnalytics,bindPublication,publicationLearning,synchronizePublicationObservations,type MetricSnapshot} from './personaPublicationAnalytics';
import {personaWorkerUrl} from './personaWorkerUrl';
import {readReviewArchive,type ReviewArchiveEvidence} from './personaReviewArchive';
import {triggerEditorialDownload} from './personaEditorialMedia';
import {editorialReserve,moscowCalendarDate} from './personaEditorialReserve';
import {PERSONA_ARCHITECT_IMPORT_HASH} from './personaArchitectSeeds';

export default function LifeOSContentHub(){
 const [initialAnalytics]=useState(()=>{
  try{return {rows:loadPublicationAnalytics(localStorage),error:''}}
  catch{return {rows:[] as MetricSnapshot[],error:'Не удалось прочитать статистику. Исходная история сохранена; восстановите проверенную резервную копию.'}}
 });
 const [notice,setNotice]=useState(''),[raw,setRaw]=useState(''),[records,setRecords]=useState<MetricSnapshot[]>(initialAnalytics.rows);
 const [binding,setBinding]=useState<Record<string,string>>({});
 useEffect(()=>{
  let active=true,busy=false;const abort=new AbortController();
  const sync=async()=>{if(busy)return;busy=true;try{
   const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(10000)]);
   const health=await fetch(personaWorkerUrl+'/health',{signal}).then(r=>{if(!r.ok)throw Error('Worker недоступен');return r.json()});
   if(typeof health.token!=='string')throw Error('Нет локальной авторизации');
   const response=await fetch(personaWorkerUrl+'/publication-observations',{headers:{'X-Persona-Worker-Token':health.token},signal});
   if(!response.ok)throw Error('Синхронизация статистики недоступна');const data=await response.json();
   if(data.version!==1)throw Error('Неподдерживаемая версия статистики');
   if(active){if(Array.isArray(data.packets)&&data.packets.length===0){setNotice('В Worker пока нет наблюдений; источник сбора не подтверждён.');return}setRecords(synchronizePublicationObservations(localStorage,data.packets));setNotice('История синхронизирована с Worker. Публичная видимость отдельно не подтверждена.')}
  }catch(e){if(active)setNotice((e as Error).message+'; существующая история сохранена.')}finally{busy=false}};
  void sync();const timer=setInterval(()=>void sync(),5*60*1000);return()=>{active=false;abort.abort();clearInterval(timer)};
 },[]);
 const projects=loadPersonaProjects(localStorage,()=>personaRandomUUID()).projects,posts=loadEditorialStore(localStorage).posts;
 const [archiveState,setArchiveState]=useState<{key:string;records:Map<string,ReviewArchiveEvidence>;error:string}>({key:'',records:new Map(),error:''});
 const [archiveRefresh,setArchiveRefresh]=useState(0);
 const startDate=moscowCalendarDate(new Date());
 const baseReserve=editorialReserve(posts,startDate);
 const scheduled=baseReserve.rows.flatMap(row=>row.materials);
 const archiveKey=JSON.stringify(scheduled.map(item=>[item.id,item.revision]));
 useEffect(()=>{
  let active=true;
  const load=async()=>{
   const records=new Map<string,ReviewArchiveEvidence>();let error='';
   for(const item of scheduled){
    if(!active)return;
    const post=posts.find(p=>p.id===item.id);if(!post)continue;
    try{const archived=await readReviewArchive(post);if(archived)records.set(post.id,archived.evidence)}
    catch(e){error=e instanceof Error?e.message:String(e)}
   }
   if(active)setArchiveState({key:archiveKey,records,error});
  };
  void load();return()=>{active=false};
 },[archiveKey,archiveRefresh]);
 const reserve=editorialReserve(posts,startDate,archiveState.key===archiveKey&&!archiveState.error?archiveState.records:undefined);
 async function downloadArchive(id:string){
  try{const post=posts.find(p=>p.id===id);if(!post)throw Error('Материал не найден');
   const record=await readReviewArchive(post);if(!record)throw Error('Нет архива текущей редакции');
   triggerEditorialDownload(record.blob,id+'-LOCAL-REVIEW.zip');
  }catch(e){setNotice(e instanceof Error?e.message:String(e))}
 }
 const choices=[...posts.map(p=>({id:p.id,title:p.title})),...projects.map(p=>({id:p.id,title:p.title}))];
 function openEditorial(id:string){location.hash='#persona/editorial/'+id}
 function record(){
  try{setRecords(importPublicationAnalytics(localStorage,JSON.parse(raw)));setRaw('');setNotice('Наблюдения сохранены. Прежние данные не заменены.')}
  catch(e){setNotice(e instanceof Error?e.message:String(e))}
 }
 return <section className="lifeosContentHub" aria-label="Управление контентом Life OS" data-testid="lifeos-content-hub">
  <h2>Контент · Life OS</h2>
  <p>Здесь расписание, идеи Stories и аналитика. Persona отвечает за производство. Планы и метрики не являются разрешением на публикацию.</p>
  <PersonaWeeklyContentCalendar videos={projects} editorialPosts={posts} onStartVideo={id=>{location.hash='#persona/from-calendar/video/'+id}} onStartCarousel={openEditorial} onStartPhoto={openEditorial} onImportReels={()=>{location.hash=PERSONA_ARCHITECT_IMPORT_HASH}}/>
  <section aria-label="Недельный производственный резерв" data-testid="persona-editorial-reserve">
   <h3>Резерв · следующие 7 дней</h3>
   <p>{reserve.startDate} — {reserve.endDate} · МСК. Дней с назначенным редакционным материалом: {reserve.assignedDays}/7. Дней с пройденными редакционными условиями: {reserve.editorialCandidateDays}/7.</p>
   <p>Дней с локальным архивом, прошедшим сверку SHA-256: {reserve.archivedDays===null?'неизвестно':reserve.archivedDays+'/7'}. Количество полностью готовых публикаций: неизвестно. Музыка и доставка отдельно.</p>
   <button type="button" onClick={()=>setArchiveRefresh(n=>n+1)}>Перепроверить архивы</button>
   {archiveState.error&&<p role="alert">{archiveState.error}</p>}
   {reserve.rows.map(row=><div key={row.date} className="captureCard">
    <b>{row.date}</b>{row.materials.length===0?<p>Свободный редакционный слот; внешнее расписание не сверено.</p>:row.materials.map(item=><div key={item.id}><button type="button" onClick={()=>openEditorial(item.id)}>{item.title}</button><p>{item.blockers.length?item.blockers.join(' · '):'Редакционные условия выполнены; нужны реальные файлы и музыкальное сопровождение'}</p>{item.archive&&<div><p>Архив текущей редакции: {item.archive.technical} · {item.archive.visual}. Независимость визуального критика ещё не подтверждена.</p><button type="button" onClick={()=>void downloadArchive(item.id)}>Скачать проверенный архив черновика</button></div>}</div>)}
    {row.status==='MULTIPLE_COMMITMENTS'&&<p>Несколько назначенных материалов: не переносить автоматически.</p>}
   </div>)}
  </section>
  <details><summary>План на 90 дней</summary><PersonaEditorialCalendar occupiedDates={posts.flatMap(p=>p.scheduledDate?[p.scheduledDate]:[])}/></details>
  <section aria-label="Аналитика публикаций">
   <h3>Результаты публикаций · Metricool</h3>
   {initialAnalytics.error&&<p role="alert">{initialAnalytics.error}</p>}
   <p>История автоматически синхронизируется с локальным Worker. Сборщик подключённого сервиса должен передавать туда наблюдения; пустой архив не означает успешный сбор. Недоступные метрики остаются неизвестными. Статистика не подтверждает публичную видимость публикации.</p>
   {publicationLearning(records).map(item=><div key={item.latest.url} className="captureCard">
    <a href={item.latest.url} target="_blank" rel="noreferrer">{choices.find(c=>c.id===item.contentId)?.title??(item.latest.platform==='tiktok'?'Публикация TikTok':'Публикация Instagram')}</a>
    <p>Наблюдение: {new Date(item.latest.observedAt).toLocaleString('ru-RU')} · {item.history.length} снимков статистики</p>
    <p>Просмотры: {item.latest.views??'—'} · охват: {item.latest.reach??'—'} · лайки: {item.latest.likes??'—'} · комментарии: {item.latest.comments??'—'}</p>
    <p>Сохранения: {item.latest.saves??'—'} · репосты: {item.latest.shares??'—'} · подписки: {item.latest.follows??'—'}</p>
    <p>Вовлечённость от охвата: {item.engagement===null?'—':item.engagement.toFixed(2)+'%'} · просмотров на охваченный аккаунт: {item.viewsPerReach===null?'—':item.viewsPerReach.toFixed(2)}</p>
    {item.unchanged&&<p>Значения не изменились с прошлого наблюдения; возможна задержка обновления.</p>}
    {!item.contentId&&<div><label>Привязать точный материал <select value={binding[item.latest.url]??''} onChange={e=>setBinding(v=>({...v,[item.latest.url]:e.target.value}))}><option value="">Выберите материал</option>{choices.map(c=><option key={c.id} value={c.id}>{c.title} · {c.id}</option>)}</select></label><button type="button" disabled={!binding[item.latest.url]} onClick={()=>{try{setRecords(bindPublication(localStorage,item.latest.url,binding[item.latest.url]));setNotice('Связь сохранена')}catch(e){setNotice(String(e))}}}>Связать</button></div>}
    {item.hypotheses.map(h=><p key={h}>Гипотеза: {h}</p>)}
    <small>{item.limitations}</small>
   </div>)}
   <label>Импорт JSON наблюдений <textarea value={raw} onChange={e=>setRaw(e.target.value)}/></label>
   <button type="button" disabled={!raw.trim()} onClick={record}>Сохранить статистику</button>
   <label>Или выбрать JSON-файл <input type="file" accept=".json,application/json" onChange={async e=>{const input=e.currentTarget,file=input.files?.[0];if(!file)return;try{if(file.size>2000000)throw Error('Файл слишком большой');setRecords(importPublicationAnalytics(localStorage,JSON.parse(await file.text())));setNotice('Наблюдения сохранены')}catch(error){setNotice(String(error))}input.value=''}}/></label>
   {notice&&<p role="status">{notice}</p>}
  </section>
 </section>;
}
