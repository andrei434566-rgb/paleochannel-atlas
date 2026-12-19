import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const file=new URL('../../Приложение/Мировой атлас/Палеорусла Земли.html',import.meta.url).href;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
const observe=page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
};
try {
  const page=await browser.newPage({offline:true,acceptDownloads:true,viewport:{width:1440,height:1080}});
  observe(page);
  await page.goto(file+'#reservoir/samara');
  const section=page.locator('#reservoir-samara'),map=section.locator('.b2-map'),detail=section.locator('.b2-details');
  await section.waitFor();
  assert.equal(await page.locator('#reservoir-samara-link').getAttribute('aria-current'),'page');
  assert.equal(await map.locator('[data-site]').count(),4);
  assert.equal(await detail.locator('.b2-well-choice').count(),4);
  assert.match(await detail.innerText(),/13,7 %/);
  assert.match(await detail.innerText(),/300 т\/сут/);
  await detail.getByRole('button',{name:'№ 130'}).click();
  assert.equal(await detail.locator('tbody tr').count(),4);
  assert.match(await detail.locator('tbody tr').last().innerText(),/1\s200/);
  assert.match(await detail.locator('h5').last().innerText(),/1\s220,8–1\s245,7 м/);
  await map.locator('[data-site=yablonevyi]').click();
  await detail.getByRole('heading',{name:'Яблоневый овраг'}).waitFor();
  assert.match(await detail.innerText(),/скв\. 33 и 49/);
  await section.locator('.b2-site[data-site=shilyaev]').click();
  await detail.getByRole('heading',{name:'Шиляевское · скв. 1'}).waitFor();
  assert.match(await detail.innerText(),/А₄/);
  await page.goBack();
  await detail.getByRole('heading',{name:'Яблоневый овраг'}).waitFor();

  const downloaded=page.waitForEvent('download');
  await section.getByRole('button',{name:'Скачать GeoJSON'}).click();
  const data=JSON.parse(await readFile(await (await downloaded).path(),'utf8'));
  assert.equal(data.type,'FeatureCollection');
  assert.equal(data.features.filter(feature=>feature.geometry===null).length,2);
  const zol=data.features.find(feature=>feature.id==='zolnoe');
  assert.deepEqual(zol.geometry.coordinates,[49.8318,53.4335]);
  assert.deepEqual(zol.properties.wells[1].beds.at(-1),[1239,1245,1200]);
  assert.match(zol.properties.locationRole,/месторождения/);

  const mobile=await browser.newPage({offline:true,viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  observe(mobile);
  await mobile.goto(file+'#reservoir/samara');
  await mobile.locator('.b2-marker').first().waitFor();
  await mobile.locator('.b2-marker[data-site=lnyanoe]').click();
  await mobile.locator('.b2-details').getByRole('heading',{name:'Льняное'}).waitFor();
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  const clipped=await mobile.locator('.b2-marker-label').evaluateAll(labels=>labels.some(label=>{
    const box=label.getBoundingClientRect(),map=label.closest('.b2-map').getBoundingClientRect();
    return box.x<map.x||box.right>map.right||box.y<map.y||box.bottom>map.bottom;
  }));
  assert.equal(clipped,false);
  await mobile.goto(file+'#reservoir/samara');
  await mobile.locator('.b2-details').getByRole('heading',{name:'Зольненское (Зольный овраг)'}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Verified offline B₂ map, published well values, deep links, GeoJSON georeferencing, and mobile controls.');
} finally {
  await browser.close();
}
