import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const file=new URL('../../Приложение/Мировой атлас/Палеорусла Земли.html',import.meta.url).href;
const expected=JSON.parse(await readFile(new URL('channel-types.json',import.meta.url),'utf8'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
function observe(page) {
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
}

try {
  const desktop=await browser.newPage({offline:true,viewport:{width:1440,height:1010},acceptDownloads:true});
  observe(desktop);
  await desktop.goto(file);
  await desktop.getByRole('link',{name:'Типы русел',exact:true}).click();
  const workspace=desktop.locator('#type-page');
  const heading=workspace.locator('.type-intro h3');
  const waitForHeading=name=>workspace.getByRole('heading',{name,exact:true}).waitFor();
  await workspace.waitFor();
  assert.equal(await workspace.locator('.type-choice').count(),expected.types.length);
  assert.equal(await heading.innerText(),'Меандрирующие');
  assert.equal(await workspace.locator('.type-overline').allTextContents().then(labels=>labels.slice(1).join('|')),'Современный пример|Древний аналог');
  await workspace.getByRole('button',{name:'Снимок NASA'}).click();
  assert.equal(await workspace.locator('img:visible').evaluate(img=>img.naturalWidth>100),true);
  await workspace.getByRole('button',{name:'Рисунок статьи'}).click();
  await workspace.getByRole('link',{name:/Shan и др.*Рис. 12/}).waitFor();
  await workspace.getByRole('link',{name:'Паспорт и 3D-модель'}).click();
  await desktop.waitForURL(/#atlas\/daqing\/volume$/);
  await desktop.goBack();
  await waitForHeading('Меандрирующие');
  await workspace.getByRole('button',{name:'Дельты и авандельты'}).click();
  await waitForHeading('Дельты с речным доминированием');
  assert.equal(await workspace.locator('.type-choice').count(),expected.types.filter(item=>item.group==='delta').length);
  await workspace.getByRole('button',{name:'Все обстановки'}).click();
  const search=workspace.getByRole('searchbox');
  await search.fill('Волга-Урала');
  assert.equal(await workspace.locator('.type-choice').count(),0);
  await search.fill('Волго-Урала');
  assert.equal(await workspace.locator('.type-choice').count(),1);
  await workspace.getByRole('link',{name:/Подводные каналы авандельты/}).click();
  await waitForHeading('Подводные каналы авандельты');
  await search.clear();
  const plans=new Set();
  for(const item of expected.types) {
    await desktop.goto(file+'#types/'+item.id);
    await waitForHeading(item.name);
    assert.equal(await workspace.locator('.type-example.modern h4').innerText(),item.modern.name);
    assert.equal(await workspace.locator('.type-example.ancient h4').innerText(),item.ancient.name);
    if(item.modern.photo) await workspace.getByRole('button',{name:'Схема'}).click();
    plans.add(await workspace.locator('.type-visual canvas').evaluate(canvas=>canvas.toDataURL()));
  }
  assert.equal(plans.size,expected.types.length);
  const downloaded=desktop.waitForEvent('download');
  await workspace.getByRole('button',{name:'Скачать типологию'}).click();
  assert.deepEqual(JSON.parse(await readFile(await (await downloaded).path(),'utf8')),expected);
  await desktop.goto(file+'#types/tide-delta');
  await waitForHeading('Дельты с приливным доминированием');
  await workspace.getByRole('button',{name:'Снимок NASA'}).click();
  assert.match(await workspace.locator('.type-visual figcaption a').getAttribute('href'),/ganges-river-delta/);
  await workspace.getByRole('button',{name:'Схема'}).click();
  await desktop.screenshot({path:fileURLToPath(new URL('types-desktop.png',import.meta.url)),timeout:9000});

  const mobile=await browser.newPage({offline:true,viewport:{width:390,height:845},isMobile:true,hasTouch:true});
  observe(mobile);
  await mobile.goto(file+'#types');
  await mobile.getByRole('heading',{name:'Меандрирующие',exact:true}).waitFor();
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  await mobile.locator('#type-page').getByRole('button',{name:'Глубоководные системы'}).tap();
  await mobile.getByRole('heading',{name:'Подводные каньоны',exact:true}).waitFor();
  assert.equal(await mobile.locator('.type-choice').count(),3);
  await mobile.screenshot({path:fileURLToPath(new URL('types-mobile.png',import.meta.url)),timeout:9000});
  assert.deepEqual(errors,[]);
  console.log(`Verified ${expected.types.length} paired examples, distinct plans, filters, search, 3D links, photo credit and offline use.`);
} finally {
  await browser.close();
}
