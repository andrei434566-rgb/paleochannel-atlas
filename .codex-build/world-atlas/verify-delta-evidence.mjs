import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const file=new URL('../../Приложение/Мировой атлас/Палеорусла Земли.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
function observe(page) {
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
}

try {
  const desktop=await browser.newPage({offline:true,viewport:{width:1440,height:1120}});
  observe(desktop);
  await desktop.goto(file+'#types/river-delta/models');
  await desktop.getByRole('link',{name:'Полевые данные',exact:true}).click();
  await desktop.waitForURL(/#types\/river-delta\/evidence$/);
  await desktop.locator('.delta-evidence-card').nth(1).waitFor();
  const [miss,ferron]=await desktop.locator('.delta-evidence-card').all();
  assert.match(await miss.innerText(),/0,52 м/);
  await ferron.getByRole('button',{name:'T9 · IC-1E'}).click();
  assert.match(await ferron.locator('tbody').innerText(),/T9-72\s+42,17\s+8\s+565,42/);

  await ferron.getByRole('button',{name:'IC-5A'}).click();
  const slider=ferron.getByRole('slider',{name:/Положение по разрезу/});
  await slider.fill('214.15');
  assert.match(await ferron.locator('.delta-depth-readout').innerText(),/214,15/);
  await slider.fill('212.8');
  assert.match(await ferron.locator('.delta-depth-readout').innerText(),/718,2 @ 212,8/);
  const sketch=ferron.locator('.delta-spatial');
  const image=await sketch.evaluate(canvas=>canvas.toDataURL());
  await ferron.getByRole('slider',{name:/Поворот/}).fill('60');
  assert.notEqual(await sketch.evaluate(canvas=>canvas.toDataURL()),image);
  await ferron.getByRole('slider',{name:/Поворот/}).fill('-22');
  await ferron.getByText('Керновая колонка и каротаж UGS').click();
  await desktop.waitForFunction(()=>[...document.querySelectorAll('details[open] img')].some(img=>img.complete&&img.naturalWidth>300));
  await ferron.getByText('Керновая колонка и каротаж UGS').click();
  await miss.getByRole('button',{name:'Boring 5'}).click();
  assert.equal(await miss.locator('tbody tr').count(),7);
  assert.match(await miss.locator('tbody').innerText(),/B5 S23\s+36,49\s+60,06\s+3,985 × 10⁻⁸/);
  await miss.getByRole('button',{name:'PS17-09'}).click();

  const [download]=await Promise.all([
    desktop.waitForEvent('download'),desktop.getByRole('button',{name:'Скачать измерения'}).click()
  ]);
  const exported=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.deepEqual(exported.wellSeries.ic5a.k.find(([depth])=>depth===212.8),[212.8,718.2]);
  assert.ok(exported.wellSeries.ic3.gr.length>50&&exported.marineSeries.ps09.length>20);
  await desktop.locator('.delta-evidence').screenshot({path:fileURLToPath(new URL('delta-evidence-desktop.png',import.meta.url))});

  const mobile=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:875}});
  observe(mobile);
  await mobile.goto(file+'#types/river-delta/evidence');
  await mobile.locator('.delta-depth').first().waitFor();
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  const boxes=await mobile.locator('.delta-spatial').evaluateAll(canvases=>canvases.map(canvas=>canvas.getBoundingClientRect()));
  assert.ok(boxes[1].top>boxes[0].top&&boxes[0].x>=0&&boxes[0].right<=390);
  assert.deepEqual(errors,[]);
  console.log('Verified offline evidence, station switching, depth, rotation, source image, export, and mobile layout.');
} finally {
  await browser.close();
}
