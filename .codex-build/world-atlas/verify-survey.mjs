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
const waitForText=(locator,text)=>locator.filter({hasText:text}).waitFor();

try {
  const page=await browser.newPage({viewport:{width:1440,height:1000},offline:true,acceptDownloads:true});
  observe(page);
  await page.goto(file);
  const total=await page.evaluate(()=>JSON.parse(document.querySelector('#catalog-data').textContent).cases.length);
  assert.equal(await page.locator('#objects-total').innerText(),String(total));
  await page.getByRole('link',{name:'Нил и Сахара',exact:true}).click();
  const survey=page.locator('#survey-view'),canvas=page.locator('#survey-canvas');
  await survey.waitFor();
  await waitForText(page.locator('#study-name'),'Рукав Нила Ахрамат');
  await page.waitForFunction(()=>document.querySelector('#survey-canvas').getContext('2d').getImageData(5,5,1,1).data[3]===255);
  assert.equal(await page.locator('#model-area').isVisible(),false);
  assert.equal(await survey.getByRole('button',{name:'Современный Нил'}).getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#survey-source').getAttribute('href'),/01379-7\/figures\/1/);
  await survey.screenshot({path:path.join(build,'survey-nile.png')});
  const initial=await canvas.evaluate(c=>c.toDataURL());
  const inferred=survey.getByRole('button',{name:'Предполагаемые участки'});
  await inferred.click();
  assert.equal(await inferred.getAttribute('aria-pressed'),'false');
  await page.waitForFunction(value=>document.querySelector('#survey-canvas').toDataURL()!==value,initial);
  const downloadPromise=page.waitForEvent('download');
  await survey.getByRole('button',{name:'Скачать PNG'}).click();
  const downloaded=await downloadPromise;
  const bytes=await readFile(await downloaded.path());
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert.equal(bytes.readUInt32BE(16),1470);
  assert.ok(bytes.length>12000);
  await page.getByRole('button',{name:'Рисунки статьи'}).click();
  await page.getByRole('button',{name:'Увеличить рисунок'}).click();
  const figure=page.getByRole('dialog');
  assert.ok(await figure.locator('img').evaluate(image=>image.complete&&image.naturalWidth>500));
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Разрез',exact:true}).click();
  assert.match(await page.locator('#model-note').innerText(),/450 м и 5 м/);
  await page.getByRole('button',{name:'Трасса русла',exact:true}).click();
  await survey.getByRole('link',{name:/Таманрассет/}).click();
  await waitForText(page.locator('#study-name'),'Таманрассет');
  assert.match(await page.locator('#record').innerText(),/520 км/);
  assert.match(await page.locator('#survey-source').getAttribute('href'),/ncomms9751\/figures\/4/);
  await survey.getByRole('button',{name:'Расчётный коридор (ось)'}).waitFor();
  await survey.screenshot({path:path.join(build,'survey-sahara.png')});
  const canyon=survey.getByRole('button',{name:'Подводный каньон Кап-Тимирис'});
  await canyon.click();
  assert.equal(await canyon.getAttribute('aria-pressed'),'false');
  await survey.getByRole('link',{name:/Ахрамат/}).click();
  await waitForText(page.locator('#study-name'),'Рукав Нила Ахрамат');
  assert.equal(await inferred.getAttribute('aria-pressed'),'false');
  await page.getByRole('link',{name:'Сравнение',exact:true}).click();
  await page.locator('#metric-choice').selectOption('channel-length');
  assert.equal(await page.locator('.metric-row').count(),2);
  assert.match(await page.locator('#metric-chart').innerText(),/≈ 64 км/);
  assert.match(await page.locator('#metric-chart').innerText(),/≈ 520 км/);
  await page.locator('#metric-choice').selectOption('buried-incision-depth');
  assert.equal(await page.locator('.metric-row').count(),1);
  assert.match(await page.locator('#metric-chart').innerText(),/≥ 25 м/);
  await page.locator('#metric-choice').selectOption('surface-channel-depth');
  assert.equal(await page.locator('.metric-row').count(),1);
  assert.match(await page.locator('#metric-chart').innerText(),/2–8 м/);
  await page.locator('.metric-row > div:first-child a').click();
  await waitForText(page.locator('#study-name'),'Рукав Нила Ахрамат');
  await page.locator('#map-preview').getByRole('link',{name:'Трасса русла'}).click();
  await survey.waitFor();

  for(const width of [390,320]) {
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,offline:true});
    observe(mobile);
    await mobile.goto(file+'#atlas/ahramat/trace');
    const mobileSurvey=mobile.locator('#survey-view');
    await mobileSurvey.waitFor();
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobileSurvey.getByRole('button',{name:'Современный Нил'}).tap();
    assert.equal(await mobileSurvey.getByRole('button',{name:'Современный Нил'}).getAttribute('aria-pressed'),'false');
    if(width===390) await mobileSurvey.screenshot({path:path.join(build,'survey-mobile.png')});
    await mobileSurvey.getByRole('link',{name:/Таманрассет/}).tap();
    await waitForText(mobile.locator('#study-name'),'Таманрассет');
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobile.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Verified both African cases, three switchable layers per map, source figure, PNG, length comparison, separated depth metrics, and offline mobile layouts.');
} finally {
  await browser.close();
}
