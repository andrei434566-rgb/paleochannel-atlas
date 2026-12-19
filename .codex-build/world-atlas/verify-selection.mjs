import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const build=path.dirname(fileURLToPath(import.meta.url));
const file=pathToFileURL(path.resolve(build,'../../Приложение/Мировой атлас/Палеорусла Земли.html')).href;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
function observe(page) {
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
}
async function download(page,button) {
  const downloadStarted=page.waitForEvent('download');
  await button.click();
  return downloadStarted;
}
async function readPNG(page,button,name) {
  const downloaded=await download(page,button);
  const contents=await readFile(await downloaded.path());
  assert.equal(contents.subarray(1,4).toString(),'PNG');
  assert.equal(contents.readUInt32BE(16),1470);
  assert.ok(contents.readUInt32BE(20)>950);
  assert.ok(contents.length>12000);
  if(name) await downloaded.saveAs(path.join(build,name));
  return contents;
}
const waitForText=(locator,text)=>locator.filter({hasText:text}).waitFor();

try {
  const context=await browser.newContext({viewport:{width:1440,height:1000},offline:true,acceptDownloads:true});
  const page=await context.newPage();
  observe(page);
  await page.goto(file);
  const study=page.locator('#study'),mapPreview=page.locator('#map-preview');
  const count=page.locator('#saved-count'),only=page.locator('#only-saved');
  const search=page.getByRole('searchbox');
  const saveDaqing=study.getByRole('button',{name:'Сохранить в подборку: Дацин'});
  await saveDaqing.click();
  assert.equal(await study.getByRole('button',{name:'Убрать из подборки: Дацин'}).getAttribute('aria-pressed'),'true');
  assert.equal(await mapPreview.getByRole('button',{name:'Убрать из подборки: Дацин'}).getAttribute('aria-pressed'),'true');
  assert.equal(await count.innerText(),'1');
  await search.fill('Бангладеш');
  await mapPreview.getByRole('button',{name:'Сохранить в подборку: Палеорусло Ганга'}).click();
  await search.clear();
  await only.click();
  assert.equal(await page.locator('#results .result').count(),2);
  await waitForText(page.locator('#map-count'),'В кадре 2 из 2');
  await page.reload();
  assert.equal(await count.innerText(),'2');
  await only.click();
  await page.locator('#open-selection').click();
  const comparison=page.locator('[data-page=compare]');
  await comparison.waitFor();
  assert.match(page.url(),/#compare\/saved$/);
  const metric=page.locator('#metric-choice');
  const list=page.locator('#selection-list');
  assert.equal(await list.locator('li').count(),2);
  await metric.selectOption('channel-width');
  assert.equal(await page.locator('.metric-row').count(),2);
  assert.match(await page.locator('.metric-row').first().innerText(),/100 м/);
  await metric.selectOption('thalweg-depth');
  assert.equal(await page.locator('.metric-row').count(),1);
  assert.match(await page.locator('#metric-summary').innerText(),/отсутствует: Дацин/);
  const selectionDownload=await download(page,page.locator('#selection-export'));
  const backup=JSON.parse(await readFile(await selectionDownload.path(),'utf8'));
  assert.deepEqual(backup.ids,['daqing','ganges']);
  assert.ok(backup.cases.every(item=>item.metrics.length&&item.sources.length));
  await list.getByRole('button',{name:'Убрать из подборки: Дацин'}).click();
  assert.equal(await list.locator('li').count(),1);
  await page.locator('#selection-file').setInputFiles({
    name:'example.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({...backup,ids:['daqing','ganges','daqing','unknown-case']}))
  });
  await waitForText(page.locator('#selection-status'),'Добавлено из файла: 1. Не найдено в каталоге: 1.');
  assert.equal(await list.locator('li').count(),2);
  await page.locator('#selection-file').setInputFiles({
    name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"x":')
  });
  await waitForText(page.locator('#selection-status'),'Не удалось загрузить подборку');
  assert.equal(await list.locator('li').count(),2);
  await page.locator('#selection-choice').selectOption('kalch');
  await page.locator('#selection-add').click();
  assert.equal(await list.locator('li').count(),3);
  await page.locator('#selection-map').click();
  await waitForText(page.locator('#map-count'),'В кадре 3 из 3');
  assert.equal(await only.getAttribute('aria-pressed'),'true');
  await page.goBack();
  await comparison.waitFor();
  await metric.selectOption('channel-width');
  await comparison.screenshot({path:path.join(build,'selection-compare.png')});
  await list.getByRole('link',{name:'Палеорусло Ганга'}).click();
  await study.getByRole('heading',{name:'Палеорусло Ганга',exact:true}).waitFor();
  await study.getByRole('button',{name:'Разрез',exact:true}).click();
  await study.getByRole('button',{name:'Под покровом',exact:true}).click();
  await page.locator('#slice').press('Home');
  await study.getByRole('button',{name:'Ссылка на вид'}).click();
  const share=page.getByRole('dialog',{name:'Ссылка на карточку'});
  const url=await share.locator('input').inputValue();
  assert.match(url,/#atlas\/ganges\/section\/cover\/12\/25\/34$/);
  await share.getByRole('button',{name:'Копировать ссылку'}).click();
  await share.getByRole('status').filter({hasText:/Ссылка скопирована|Адрес выделен/}).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await share.isVisible(),false);

  const linked=await context.newPage();
  observe(linked);
  await linked.goto(url);
  assert.equal(await linked.locator('#study-name').innerText(),'Палеорусло Ганга');
  assert.equal(await linked.locator('#scene').getAttribute('data-view'),'section');
  assert.equal(await linked.locator('#slice').inputValue(),'12');
  assert.equal(await linked.getByRole('button',{name:'Под покровом',exact:true}).getAttribute('aria-pressed'),'true');
  const modelDownload=linked.locator('#model-png');
  const section=await readPNG(linked,modelDownload,'snapshot-section.png');
  await linked.getByRole('button',{name:'3D-модель',exact:true}).click();
  const volume=await readPNG(linked,modelDownload,'snapshot-volume.png');
  assert.notDeepEqual(section,volume);
  await linked.getByRole('button',{name:'2D-план',exact:true}).click();
  const plan=await readPNG(linked,modelDownload);
  assert.notDeepEqual(section,plan);
  await linked.getByRole('link',{name:'Разрез Ганга',exact:true}).click();
  const fieldShot=linked.locator('#field-png');
  await linked.getByRole('button',{name:/Рукав Гораи/}).click();
  const profiles=await readPNG(linked,fieldShot,'snapshot-profiles.png');
  await linked.getByRole('button',{name:'Скважины и пробы',exact:true}).click();
  const wells=await readPNG(linked,fieldShot);
  assert.notDeepEqual(profiles,wells);
  await linked.getByRole('button',{name:'3D по профилю',exact:true}).click();
  const extrusion=await readPNG(linked,fieldShot);
  assert.notDeepEqual(extrusion,wells);

  for(const width of [390,320]) {
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,offline:true});
    observe(mobile);
    await mobile.goto(file+'#compare/saved');
    const selected=mobile.locator('#selection-panel');
    await selected.waitFor();
    await waitForText(mobile.locator('#metric-summary'),'Добавьте объекты');
    assert.ok(await mobile.locator('#metric-choice').isDisabled());
    await mobile.locator('#selection-choice').selectOption('moodies');
    await mobile.locator('#selection-add').tap();
    await waitForText(mobile.locator('#metric-summary'),'нет объектов с численными измерениями');
    await mobile.locator('#selection-choice').selectOption('daqing');
    await mobile.locator('#selection-add').tap();
    assert.equal(await mobile.locator('.metric-row').count(),1);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390) await mobile.locator('[data-page=compare]').screenshot({path:path.join(build,'selection-mobile.png')});
    await selected.getByRole('link',{name:'Дацин',exact:true}).tap();
    await mobile.locator('#study-name').filter({hasText:'Дацин'}).waitFor();
    await mobile.getByRole('button',{name:'Ссылка на вид'}).tap();
    assert.ok(await mobile.getByRole('dialog',{name:'Ссылка на карточку'}).isVisible());
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobile.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Verified offline selection, browser persistence, map synchronization, filtered comparison, JSON restore, deep links, PNG snapshots, and 390px/320px layouts.');
} finally {
  await browser.close();
}
