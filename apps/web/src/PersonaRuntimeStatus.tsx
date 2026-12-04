import React,{useEffect,useState} from 'react';
import {personaWorkerUrl} from './personaWorkerUrl';
type CountStatus={status:string;total?:number|null;scored?:number|null;selected?:number|null;indexed?:number|null;legacyReportedCount?:number|null;legacyResult?:string|null};
type LocalTask={computationStatus?:string|null;materialStatus?:string|null;authorApproval?:string|null;id:string;title:string;executor:string;status:string;stage:string;startedAt:string|null;durationMs:number|null;lastActivityAt:string|null;activityKind:string|null;heartbeatFresh:boolean|null;completedSteps:string[];reason:string|null;etaAt:string|null;progressPercent:number|null;deadlineAt:string|null};
type Runtime={version:1;checkedAt?:string;cache:string;personal:CountStatus;references:CountStatus;photos:CountStatus;frameIndex:CountStatus;videoIndex:CountStatus;backgroundEnabled:boolean;background:string;tasks?:{status:string;items:LocalTask[]};components:{components:{ffmpeg:boolean;whisper:boolean;ollama:boolean}}};
const labels:Record<string,string>={CONFIGURED:'Настроена',NOT_CONFIGURED:'Не настроена',INDEXED:'Индекс сохранён',PRESENT:'Отчёт есть',MISSING:'Нет данных',INVALID:'Некорректный отчёт',UNKNOWN:'Не проверено',SCORES_AVAILABLE:'Оценки доступны',UNSUPPORTED_CHECKPOINT:'Нужна совместимость формата',NO_SCORES:'Нет оценок',RECENT_HEARTBEAT:'Недавний сигнал активности',STALE_HEARTBEAT:'Нет свежего сигнала активности',REPORT_AVAILABLE:'Отчёт сохранён',DISABLED:'Отключён',IDLE:'Ожидание',RUNNING:'Выполняется',WAITING_FOR_PHOTOS:'Ожидание фотоанализа',ERROR:'Ошибка'};
const label=(s:string)=>labels[s]??'Неизвестное состояние';
const taskLabels:Record<string,string>={RUNNING:'Выполняется',WAITING:'Ожидает',WAITING_EXISTING_LOCAL_INFERENCE:'Ожидает исполнителя',RUNNING_EXISTING_BATCH:'Выполняется',FAILED:'Ошибка',BLOCKED:'Заблокировано',BLOCKED_OR_FAILED:'Остановлено с ошибкой',RESOURCE_BLOCKED:'Недостаточно ресурсов',FINISHED:'Завершено',COMPLETED:'Завершено',SAVED_FOR_REVIEW:'Результат сохранён',PASS:'Завершено',PAUSED:'Приостановлено',STOPPED:'Остановлено',INTERRUPTED:'Прервано без итоговой записи',UNCONFIRMED:'Выполнение не подтверждено',UNAVAILABLE:'Журнал недоступен'};
const time=(s:string|null|undefined)=>s&&Number.isFinite(Date.parse(s))?new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(s)):'Не записано';
const duration=(ms:number|null)=>ms!==null&&Number.isFinite(ms)&&ms>=0?`${Math.floor(ms/3600000)} ч ${Math.floor(ms/60000)%60} мин ${Math.floor(ms/1000)%60} с`:'Не подтверждена';
export default function PersonaRuntimeStatus(){
 const [data,setData]=useState<Runtime|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let closed=false,inFlight=false,controller:AbortController|undefined;
  const load=async()=>{
   if(closed||inFlight)return;inFlight=true;controller=new AbortController();
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(12000)]);
   setBusy(true);setMessage('');
   try{
    const health=await fetch(personaWorkerUrl+'/health',{cache:'no-store',signal});
    if(!health.ok)throw Error('Локальный Worker недоступен');
    const h=await health.json();
    if(h.service!=='persona-media-worker'||h.runtimeProtocol!==1||typeof h.token!=='string')throw Error('Запущена несовместимая версия Worker');
    const r=await fetch(personaWorkerUrl+'/runtime-status',{cache:'no-store',headers:{'X-Persona-Worker-Token':h.token},signal});
    if(!r.ok)throw Error('Диагностика недоступна');
    const d=await r.json() as Runtime;
    if(d.version!==1||!d.personal||!d.references||!d.photos||!d.frameIndex||!d.videoIndex||!d.components?.components)throw Error('Некорректный диагностический отчёт');
    if(!closed)setData(d);
   }catch(e){if(!closed)setMessage(e instanceof Error?e.message:'Диагностика недоступна')}
   finally{inFlight=false;if(!closed)setBusy(false)}
  };
  void load();const timer=window.setInterval(()=>void load(),15000);
  return()=>{closed=true;window.clearInterval(timer);controller?.abort()};
 },[refresh]);
 return <section aria-label="Готовность локальной Persona" data-testid="persona-runtime-status">
  <h3>Готовность системы</h3>
  <button type="button" disabled={busy} onClick={()=>setRefresh(n=>n+1)}>Обновить диагностику</button>
  {busy&&<p role="status">Проверяю локальные компоненты…</p>}
  <p>Автообновление каждые 15 секунд · время московское.</p>
  {message&&<p role="alert">{message}{data?' Показаны последние полученные данные; они могут быть устаревшими.':''}</p>}
  {data&&<div>
   <p>Последняя проверка: {time(data.checkedAt)}</p>
   <section aria-label="Локальные задачи" data-testid="persona-runtime-tasks">
    <h4>Локальные задачи</h4>
    {!data.tasks?.items.length&&<p>{data.tasks?.status==='INVALID_CONFIGURATION'?'Некорректная настройка источников задач.':'Источники задач не настроены; отсутствие записей не означает отсутствие работающих процессов.'}</p>}
    {data.tasks?.items.map(task=><article key={task.id} className="personaEditorialNote" data-testid="persona-runtime-task" style={{overflowWrap:'anywhere'}}>
     <h5>{task.title}</h5>
     <p><strong>{taskLabels[task.status]??'Состояние не подтверждено'}</strong> · {task.executor}</p>
     <dl>
      {task.computationStatus&&<><dt>Вычисления</dt><dd>{task.computationStatus==='COMPLETED'?'Завершены':task.computationStatus}</dd></>}
      {task.materialStatus&&<><dt>Готовность материала</dt><dd>{task.materialStatus==='NEEDS_REVISION'?'Требуется доработка':task.materialStatus==='AWAITING_AUTHOR'?'Ожидает автора':task.materialStatus}</dd></>}
      {task.authorApproval&&<><dt>Авторское утверждение</dt><dd>{task.authorApproval==='PENDING'?'Не получено':task.authorApproval}</dd></>}
      <dt>Текущий этап</dt><dd>{task.stage}</dd>
      <dt>Начало</dt><dd>{time(task.startedAt)}</dd>
      <dt>Продолжительность</dt><dd>{duration(task.durationMs)}</dd>
      <dt>Последняя активность</dt><dd>{time(task.lastActivityAt)}{task.activityKind==='journal'?' · запись журнала':task.activityKind==='heartbeat'?' · heartbeat':task.activityKind==='finished'?' · завершение':''}</dd>
      <dt>Выполненные шаги</dt><dd>{task.completedSteps.length?<ul>{task.completedSteps.map((step,i)=><li key={i}>{step}</li>)}</ul>:'В журнале не перечислены'}</dd>
      <dt>Причина остановки или ожидания</dt><dd>{task.reason||'Не указана'}</dd>
     </dl>
     {task.heartbeatFresh===false&&['RUNNING','WAITING','UNCONFIRMED'].includes(task.status)&&<p>Нет свежего heartbeat. Это само по себе не подтверждает остановку процесса.</p>}
     {task.progressPercent!==null&&Number.isFinite(task.progressPercent)&&task.progressPercent>=0&&task.progressPercent<=100&&<p>Измеренный прогресс: {task.progressPercent}%</p>}
     {task.etaAt&&<p>Прогноз по измеренному темпу: {time(task.etaAt)}</p>}
     {task.deadlineAt&&['RUNNING','WAITING','UNCONFIRMED'].includes(task.status)&&<p>Лимит ожидания: {time(task.deadlineAt)} — это не прогноз завершения.</p>}
    </article>)}
   </section>
   <p>Библиотека: {label(data.cache)}</p>
   <p>Личные материалы: {label(data.personal.status)} · {data.personal.total??'—'}</p>
   <p>Референсы: {label(data.references.status)} · {data.references.total??'—'}</p>
   <p>Фото: {label(data.photos.status)} · проверенные записи: {data.photos.scored??'—'} · прежний отчёт: {data.photos.legacyReportedCount??'—'} · отобрано ранее: {data.photos.selected??'—'}</p>
   <p>Кадры референсов: {label(data.frameIndex.status)} · {data.frameIndex.indexed??'—'}</p>
   <p>Видео: {label(data.videoIndex.status)} · {data.videoIndex.indexed??'—'}</p>
   <p>Фоновый анализ: {data.backgroundEnabled?label(data.background):'Отключён'}</p>
   <p>FFmpeg: {data.components.components.ffmpeg?'доступен':'не подтверждён'} · Whisper: {data.components.components.whisper?'доступен':'не подтверждён'} · текстовая модель: {data.components.components.ollama?'доступна':'не подтверждена'}</p>
   <small>Диагностика читает локальные отчёты. Она не подтверждает художественное качество, работоспособность визуальной модели или разрешение на публикацию.</small>
  </div>}
 </section>;
}
