import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const file=new URL('../../Приложение/Мировой атлас/Палеорусла Земли.html',import.meta.url).href;
const data=JSON.parse(await readFile(new URL('channel-types.json',import.meta.url),'utf8'));
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
const observe=page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
};
const paths=(page,selector)=>page.locator(selector).evaluateAll(items=>items.map(canvas=>canvas.toDataURL()));
const models='.type-model-workspace';
const sections='.type-section-preview';
const volumes='.type-volume-preview';
const ready=page=>page.waitForFunction(()=>document.querySelectorAll('.type-model-units > li').length>=2);

try {
  const desktop=await browser.newPage({offline:true,viewport:{width:1440,height:1120}});
  observe(desktop);
  await desktop.goto(file+'#types');
  await desktop.getByRole('link',{name:'3D и разрезы',exact:true}).click();
  await desktop.waitForURL(/#types\/meander\/models$/);
  await ready(desktop);
  const sectionImages=new Set();
  const volumeImages=new Set();
  for(const item of data.types) {
    await desktop.goto(file+'#types/'+item.id+'/models');
    await desktop.locator('.type-model-card.ancient').getByRole('heading',{name:item.ancient.name,exact:true}).waitFor();
    await ready(desktop);
    assert.equal(await desktop.locator(volumes).count(),2);
    assert.equal(await desktop.locator(sections).count(),2);
    for(const kind of ['modern','ancient']) {
      const target=desktop.locator(`.type-model-card.${kind} .type-model-units :is([data-material=sand],[data-material=gravel])`);
      assert.ok(await target.count()>0,`${item.id}/${kind} has no candidate facies at the opening cut`);
    }
    (await paths(desktop,sections)).forEach(image=>sectionImages.add(image));
    (await paths(desktop,volumes)).forEach(image=>volumeImages.add(image));
  }
  assert.equal(sectionImages.size,2*data.types.length);
  assert.equal(volumeImages.size,2*data.types.length);

  await desktop.goto(file+'#types/meander/models');
  await ready(desktop);
  const initialSections=await paths(desktop,sections);
  const initialVolumes=await paths(desktop,volumes);
  const cut=desktop.locator('#type-model-cut');
  await cut.fill('30');
  await desktop.waitForFunction(before=>[...document.querySelectorAll('.type-section-preview')].every((canvas,i)=>canvas.toDataURL()!==before[i]),initialSections);
  assert.ok((await paths(desktop,volumes)).every((image,i)=>image!==initialVolumes[i]));
  await desktop.locator(models).getByRole('button',{name:'Продольный',exact:true}).click();
  assert.equal(await desktop.locator(models).getByRole('button',{name:'Продольный',exact:true}).getAttribute('aria-pressed'),'true');
  const rotation=desktop.locator('#type-model-angle');
  await rotation.fill('125');
  await desktop.waitForFunction(()=>document.querySelector('[for="type-model-angle"] + output').value==='125°');
  const rotated=await paths(desktop,volumes);
  const unrotatedSection=await paths(desktop,sections);
  await rotation.fill('36');
  await desktop.waitForFunction(before=>document.querySelector('.type-volume-preview').toDataURL()!==before,rotated[0]);
  assert.deepEqual(await paths(desktop,sections),unrotatedSection);
  const highlight=desktop.getByRole('button',{name:'Выделить песок и гравий',exact:true});
  await highlight.click();
  await desktop.waitForFunction(before=>document.querySelector('.type-section-preview').toDataURL()!==before,unrotatedSection[0]);
  assert.equal(await highlight.getAttribute('aria-pressed'),'false');

  await desktop.locator('#type-page').getByRole('button',{name:'Дельты и авандельты',exact:true}).click();
  await desktop.waitForURL(/#types\/river-delta\/models$/);
  await ready(desktop);
  assert.ok(await desktop.locator('.type-model-card.ancient .type-model-units').getByText(/Феррона/).count()>0);
  await desktop.screenshot({path:fileURLToPath(new URL('type-model-delta.png',import.meta.url)),timeout:12000});

  const mobile=await browser.newPage({offline:true,isMobile:true,hasTouch:true,viewport:{width:390,height:875}});
  observe(mobile);
  await mobile.goto(file+'#types/lobe/models');
  await ready(mobile);
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth),390);
  const boxes=await mobile.locator(volumes).evaluateAll(canvases=>canvases.map(canvas=>canvas.getBoundingClientRect().top));
  assert.ok(boxes[1]>boxes[0]);
  assert.equal(await mobile.locator('a[aria-current="page"]').filter({hasText:'3D и разрезы'}).count(),1);
  await mobile.locator('.type-model-card.modern').screenshot({path:fileURLToPath(new URL('type-model-mobile.png',import.meta.url)),timeout:12000});
  assert.deepEqual(errors,[]);
  console.log(`Verified ${volumeImages.size} offline volumes and sections, shared cut, orientation, rotation, facies emphasis, and mobile.`);
} finally {
  await browser.close();
}
