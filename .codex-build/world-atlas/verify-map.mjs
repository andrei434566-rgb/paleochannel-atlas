import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const build=path.dirname(fileURLToPath(import.meta.url));
const file=pathToFileURL(path.resolve(build,'../../Приложение/Мировой атлас/Палеорусла Земли.html')).href;
const catalog=JSON.parse(await readFile(path.resolve(build,'../../Приложение/Мировой атлас/Каталог палеорусел.json'),'utf8'));
const total=catalog.cases.length;
const worldCount='В кадре '+total+' из '+total;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
function observe(page) {
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
}
const waitForText=(locator,text)=>locator.filter({hasText:text}).waitFor();
const snapshot=page=>page.locator('#map-land').evaluate(canvas=>canvas.toDataURL());
const scaleNow=page=>page.locator('#map-scale').innerText().then(value=>parseFloat(value.replace(',','.')));
function capture(page,name) {
  return page.locator('.map-panel').screenshot({path:path.join(build,name)});
}

try {
  const page=await browser.newPage({viewport:{width:1440,height:1000},offline:true});
  observe(page);
  await page.goto(file);
  await page.getByRole('link',{name:'К карте',exact:true}).click();
  const map=page.getByRole('region',{name:'Карта палеорусел'});
  const count=page.locator('#map-count');
  const preview=page.locator('#map-preview');
  const region=page.locator('#map-region');
  const heading=page.locator('#study-name');
  await waitForText(count,worldCount);
  assert.ok(await page.locator('.map-pin').count()>8);
  const world=await snapshot(page);
  assert.ok(world.length>10000);
  await capture(page,'map-world.png');
  await region.selectOption('eu');
  await waitForText(count,'В кадре 6 из '+total);
  assert.ok(await scaleNow(page)>2);
  const nearby=page.getByRole('button',{name:/Объекты рядом: Стор, Торридон/});
  await nearby.click();
  assert.ok(await page.locator('#cluster').isVisible());
  const torridon=page.locator('#cluster').getByRole('button',{name:'Торридон',exact:true});
  assert.ok(await torridon.isVisible());
  await torridon.click();
  assert.equal(await preview.locator('h3').innerText(),'Торридон');
  assert.equal(await torridon.getAttribute('aria-pressed'),'true');
  assert.equal(await heading.innerText(),'Торридон');
  await capture(page,'map-europe.png');
  await page.locator('#map-in').click();
  await page.waitForFunction(()=>document.querySelector('#map-region').value==='custom');
  await map.focus();
  const beforeKeyboard=await snapshot(page);
  await map.press('ArrowLeft');
  await page.waitForFunction(previous=>document.querySelector('#map-land').toDataURL()!==previous,beforeKeyboard);
  const bounds=await map.boundingBox();
  const beforeDrag=await snapshot(page);
  await page.mouse.move(bounds.x+bounds.width*.3,bounds.y+bounds.height*.55);
  await page.mouse.down();
  await page.mouse.move(bounds.x+bounds.width*.44,bounds.y+bounds.height*.55,{steps:6});
  await page.mouse.up();
  await page.waitForFunction(previous=>document.querySelector('#map-land').toDataURL()!==previous,beforeDrag);
  const beforeWheel=await scaleNow(page);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0,-110);
  await page.keyboard.up('Control');
  await page.waitForFunction(zoom=>parseFloat(document.querySelector('#map-scale').textContent.replace(',','.'))>zoom,beforeWheel);
  await preview.getByRole('button',{name:'К точке',exact:true}).click();
  await page.waitForFunction(()=>Boolean(document.querySelector('.map-pin.selected')));
  await preview.getByRole('button',{name:'Открыть 3D и данные',exact:true}).click();
  assert.equal(await page.locator('#scene').getAttribute('data-view'),'volume');
  assert.equal(await heading.innerText(),'Торридон');
  await page.getByRole('button',{name:'Показать на карте',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.id),'map-title');
  await map.press('Home');
  await waitForText(count,worldCount);
  assert.equal(await scaleNow(page),1);
  assert.equal(await snapshot(page),world);

  const search=page.getByRole('searchbox');
  await search.fill('Бангладеш');
  await waitForText(count,'В кадре 1 из 1');
  await page.getByRole('button',{name:'На карте: Палеорусло Ганга'}).click();
  assert.equal(await preview.locator('h3').innerText(),'Палеорусло Ганга');
  await region.selectOption('eu');
  await waitForText(count,'В кадре 0 из 1');
  await preview.getByRole('button',{name:'К точке',exact:true}).click();
  await waitForText(count,'В кадре 1 из 1');
  await search.fill('неизвестное русло');
  await waitForText(count,'В кадре 0 из 0');
  assert.match(await preview.innerText(),/Нет объектов/);

  for(const width of [390,320]) {
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,offline:true});
    observe(mobile);
    await mobile.goto(file+'#map-title');
    const frame=mobile.locator('#map-stage');
    await waitForText(mobile.locator('#map-count'),worldCount);
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390) await capture(mobile,'map-mobile.png');
    await mobile.locator('#map-in').tap();
    await mobile.waitForFunction(()=>document.querySelector('#map-scale').textContent==='1,6×');
    const box=await frame.boundingBox();
    const session=await mobile.context().newCDPSession(mobile);
    const fingers=offset=>[-offset,offset].map((dx,id)=>({x:box.x+box.width/2+dx,y:box.y+box.height/2,id}));
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers(35)});
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:fingers(60)});
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await mobile.waitForFunction(()=>parseFloat(document.querySelector('#map-scale').textContent.replace(',','.'))>1.6);
    await mobile.locator('#map-reset').tap();
    await waitForText(mobile.locator('#map-count'),worldCount);
    await mobile.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Verified offline map, presets, clusters, synchronized selection, 3D navigation, keyboard, drag, wheel, mobile pinch, and filter states.');
} finally {
  await browser.close();
}
