#!/usr/bin/env node
/** Capture actual Vite UI at user-requested 390px/1440px. Never handles user media. */
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';

const origin=process.env.PERSONA_PREVIEW_URL||'http://127.0.0.1:4173';
const dir=resolve(process.env.PERSONA_SCREENSHOT_OUTPUT_DIR||'artifacts/persona-creative-studio');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.PERSONA_CHROME_PATH?{executablePath:process.env.PERSONA_CHROME_PATH}:{})});
try{
 for(const width of [390,1440]){
  const height=width===390?844:900;
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  page.on('pageerror',error=>console.error('UI page error:',error.message));
  await page.goto(origin+'/#persona',{waitUntil:'domcontentloaded',timeout:45000});
  await page.locator('.personaCreativeCompactHeader').waitFor({timeout:20000});
  const homeHeader=page.locator('.personaCreativeCompactHeader');
  const heroBounds=await homeHeader.boundingBox();
  assert.equal(await page.getByTestId('persona-quick-auto-render').isVisible(),false,'extra tools must stay folded on home');
  const creation=page.getByRole('group',{name:'Создать материал',exact:true});
  for(const name of ['+ Видео','+ Фото','Карусель'])assert.equal(await creation.getByRole('button',{name,exact:true}).isVisible(),true);
  assert.equal(await page.locator('.personaCreativeTools').isVisible(),false,'legacy tools must stay hidden until Advanced opens');
  const rootNavPosition=await page.locator('.appNavigation').evaluate(element=>getComputedStyle(element).position);
  assert.equal(rootNavPosition,'static','global navigation must not obscure Persona content');
  assert.ok((heroBounds?.width??0)>width*(width===1440?.65:.65),'creative dashboard must use available width');

  await page.screenshot({path:join(dir,'dashboard-empty-'+width+'.png'),fullPage:true,animations:'disabled'});
  await creation.getByRole('button',{name:'+ Фото',exact:true}).click();
  await page.getByRole('button',{name:'1 Исходник',exact:true}).click();
  await page.getByLabel('Исходное фото',{exact:true}).setInputFiles({name:'technical-photo.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320"><rect width="240" height="320" fill="#9c785c"/></svg>')});
  await page.getByRole('button',{name:'2 Обработка',exact:true}).click();
  await page.getByRole('slider',{name:'Яркость',exact:true}).fill('105');
  await page.getByRole('button',{name:'3 Проверка',exact:true}).click();
  assert.equal(await page.getByAltText('Предпросмотр',{exact:true}).isVisible(),true);
  await page.getByRole('button',{name:'4 Экспорт',exact:true}).click();
  const readyDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Экспорт PNG',exact:true}).click();
  const download=await readyDownload,chunks=[];
  for await(const chunk of await download.createReadStream())chunks.push(chunk);
  const png=Buffer.concat(chunks);
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),240);assert.equal(png.readUInt32BE(20),320);
  await page.goto(origin+'/#persona',{waitUntil:'domcontentloaded',timeout:30000});
  await creation.getByRole('button',{name:'+ Видео',exact:true}).click();
  await page.locator('.personaCreativeWorkspace').waitFor({timeout:20000});
  await page.goto(origin+'/#persona',{waitUntil:'domcontentloaded',timeout:30000});
  const card=page.getByTestId('persona-creative-card').first();
  await card.waitFor({timeout:20000});
  const actionColor=await card.getByRole('button').evaluate(element=>getComputedStyle(element).backgroundColor);
  assert.equal(actionColor,'rgb(18, 24, 41)','project CTA must remain a high-contrast graphite button');
  await page.screenshot({path:join(dir,'dashboard-project-'+width+'.png'),fullPage:true,animations:'disabled'});
  await card.getByRole('button').click();
  await page.locator('.personaCreativeWorkspace').waitFor({timeout:20000});
  await page.screenshot({path:join(dir,'workspace-'+width+'.png'),fullPage:true,animations:'disabled'});
  if(width===390){
   const footer=await page.locator('.personaWorkspaceFooter').evaluate(element=>getComputedStyle(element).position);
   assert.equal(footer,'fixed','mobile production navigation must remain fixed at 390px');
  }
  console.log('captured actual Persona UI at '+width+'px');
  await page.close();
 }
}finally{await browser.close()}
