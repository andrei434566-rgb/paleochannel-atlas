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
const paint=page=>page.locator('#field-canvas').evaluate(async canvas=>{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  return canvas.toDataURL();
});

try {
  const page=await browser.newPage({viewport:{width:1440,height:950},offline:true,acceptDownloads:true});
  observe(page);
  await page.goto(file);
  await page.getByRole('link',{name:'Разрез Ганга',exact:true}).click();
  await page.getByRole('heading',{name:'Ганг под поверхностью'}).waitFor();
  assert.ok(page.url().endsWith('#field'));
  assert.equal(await page.locator('#field-site').isVisible(),false);
  assert.equal(await page.locator('#field-volume-controls').isVisible(),false);
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('#field-canvas');
    return canvas.getContext('2d').getImageData(10,10,1,1).data[3]===255;
  });
  const profile=await paint(page);
  await page.screenshot({path:path.join(build,'field-profiles.png')});
  assert.match(await page.locator('#field-profile-aside').innerText(),/17\s*700/);
  assert.match(await page.locator('#field-profile-aside').innerText(),/16\s*700/);
  const gorai=page.getByRole('button',{name:/Гораи/});
  await gorai.click();
  assert.equal(await gorai.getAttribute('aria-pressed'),'true');
  assert.match(await gorai.innerText(),/3\s*200/);
  assert.notEqual(await paint(page),profile);
  const overlaid=await paint(page);
  await page.locator('#field-overlay').uncheck();
  assert.notEqual(await paint(page),overlaid);
  const reading=page.locator('#field-profile-reading');
  const initial=await reading.innerText();
  const distance=page.locator('#field-distance');
  await distance.focus();
  await page.keyboard.press('Home');
  assert.notEqual(await reading.innerText(),initial);
  assert.match(await reading.innerText(),/^0\s/);
  await page.locator('#field-canvas').click({position:{x:210,y:100}});
  assert.notEqual(await distance.inputValue(),'0');

  await page.getByRole('button',{name:'Скважины и пробы',exact:true}).click();
  const wells=page.locator('#field-well-detail');
  assert.equal(await page.locator('#field-overlay').isVisible(),false);
  assert.equal(await page.locator('#field-well').inputValue(),'601893.017');
  assert.match(await wells.innerText(),/2,48 ± 0,14/);
  assert.match(await wells.innerText(),/2,62 ± 0,15/);
  const wellsImage=await paint(page);
  await page.screenshot({path:path.join(build,'field-wells.png')});
  await page.locator('#field-well').selectOption('601893.009');
  assert.match(await wells.innerText(),/результат датирования отсутствует/);
  assert.notEqual(await paint(page),wellsImage);
  const initialMarker=await page.evaluate(()=>{
    const {x,y}=fieldState.wellTargets.find(({hole})=>hole.id==='601893.017');
    return {x,y};
  });
  await page.locator('#field-canvas').click({position:initialMarker});
  assert.equal(await page.locator('#field-well').inputValue(),'601893.017');
  await page.locator('#field-site').selectOption('pond');
  assert.match(await wells.innerText(),/пруд/iu);
  await page.locator('#field-site').selectOption('ramdia');
  assert.match(await wells.innerText(),/RD III-2/);
  assert.match(await wells.innerText(),/ненадёжным/);

  const volumeButton=page.getByRole('button',{name:'3D по профилю',exact:true});
  await volumeButton.click();
  assert.equal(await gorai.getAttribute('aria-pressed'),'true');
  const volume=await paint(page);
  const angle=page.locator('#field-angle');
  await angle.focus();
  await page.keyboard.press('End');
  assert.equal(await angle.inputValue(),'180');
  assert.notEqual(await paint(page),volume);
  await page.locator('#field-length').focus();
  await page.keyboard.press('End');
  assert.match(await page.locator('#field-length-value').innerText(),/1200/);
  const bounds=await page.locator('#field-canvas').boundingBox();
  await page.mouse.move(bounds.x+bounds.width*.5,bounds.y+bounds.height*.5);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width*.61,bounds.y+bounds.height*.5,{steps:5});
  await page.mouse.up();
  assert.notEqual(await angle.inputValue(),'180');
  await page.getByRole('button',{name:'Исходный вид'}).click();
  assert.equal(await angle.inputValue(),'27');
  assert.equal(await page.locator('#field-length').inputValue(),'650');
  await page.getByRole('button',{name:/Палеорусло Ганга/}).click();
  await paint(page);
  await page.screenshot({path:path.join(build,'field-volume.png')});
  await page.getByText('Рисунок из статьи и метод оцифровки',{exact:true}).click();
  await page.getByRole('button',{name:'Увеличить опубликованный рисунок 2'}).click();
  const dialog=page.getByRole('dialog');
  assert.ok(await dialog.isVisible());
  assert.ok(await dialog.locator('img').evaluate(image=>image.complete&&image.naturalWidth>300));
  await page.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(),false);

  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Скачать данные Ганга'}).click();
  const downloaded=await downloadPromise;
  const data=JSON.parse(await readFile(await downloaded.path(),'utf8'));
  assert.equal(data.boreholes.length,17);
  assert.equal(data.boreholes.flatMap(hole=>hole.samples).length,14);
  assert.equal(data.profiles.length,3);
  assert.match(data.article,/47786-4/);
  for(const width of [390,320]) {
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,offline:true});
    observe(mobile);
    await mobile.goto(file+'#field');
    await mobile.getByRole('heading',{name:'Ганг под поверхностью'}).waitFor();
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390) await mobile.screenshot({path:path.join(build,'field-mobile.png'),fullPage:true});
    await mobile.getByRole('button',{name:'Скважины и пробы',exact:true}).tap();
    assert.match(await mobile.locator('#field-well-detail').innerText(),/2,48 ± 0,14/);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobile.getByRole('button',{name:'3D по профилю',exact:true}).tap();
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobile.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Verified three offline field modes, source figure, 17 points, 14 samples, JSON export, and 390px/320px layouts.');
} finally {
  await browser.close();
}
