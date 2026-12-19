import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const build=path.dirname(fileURLToPath(import.meta.url));
const file=pathToFileURL(path.resolve(build,'../../Приложение/Мировой атлас/Палеорусла Земли.html')).href;
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[];
const watch=page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url())) errors.push(request.url());});
};
try {
  const desktop=await browser.newPage({viewport:{width:1440,height:950},offline:true});
  watch(desktop);
  await desktop.goto(file);
  const stage=desktop.locator('#scene'),slice=desktop.locator('#slice');
  const diagram=desktop.locator('#diagram'),inset=desktop.locator('#inset-profile');
  const paint=locator=>locator.evaluate(async canvas=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return canvas.toDataURL();
  });
  await desktop.locator('#study-name').waitFor();
  assert.equal(await stage.getAttribute('data-view'),'volume');
  await desktop.screenshot({path:path.join(build,'polish-desktop.png')});
  const previousInset=await paint(inset);
  const previousModel=await paint(diagram);
  const initial=Number(await slice.inputValue());
  await desktop.getByRole('button',{name:'Провести разрез',exact:true}).click();
  await desktop.waitForFunction(previous=>Number(document.querySelector('#slice').value)<previous-3,initial);
  await desktop.getByRole('button',{name:'Пауза',exact:true}).click();
  assert.notEqual(await paint(inset),previousInset);
  assert.notEqual(await paint(diagram),previousModel);
  const savedPosition=await slice.inputValue();
  await desktop.getByRole('button',{name:'Открыть поперечный разрез'}).click();
  assert.equal(await stage.getAttribute('data-view'),'section');
  assert.equal(await slice.inputValue(),savedPosition);

  await desktop.getByRole('button',{name:'2D-план',exact:true}).click();
  const planBounds=await diagram.boundingBox();
  await diagram.click({position:{x:planBounds.width*.72,y:planBounds.height*.5}});
  assert.ok(Number(await slice.inputValue())>66);
  await desktop.getByRole('button',{name:'Разрез',exact:true}).click();
  const tourPosition=await slice.inputValue();
  await desktop.getByRole('link',{name:'Начать экспедицию'}).click();
  await desktop.getByRole('heading',{name:'Реки архея',exact:true}).waitFor();
  assert.equal(await desktop.locator('#expedition-slot #study-name').innerText(),'Мудис');
  assert.ok(await desktop.getByRole('button',{name:'Назад',exact:true}).isDisabled());
  await desktop.screenshot({path:path.join(build,'polish-expedition.png'),fullPage:true});
  const full=desktop.getByRole('button',{name:'На весь экран',exact:true});
  if(await full.isVisible()) {
    await full.click();
    await desktop.waitForFunction(()=>!!document.fullscreenElement);
    await desktop.getByRole('button',{name:'Выйти из полного экрана'}).click();
    await desktop.waitForFunction(()=>!document.fullscreenElement);
  }
  await desktop.getByRole('button',{name:'Дальше',exact:true}).click();
  await desktop.getByRole('heading',{name:'Как скважины возвращают форму русла'}).waitFor();
  assert.equal(await stage.getAttribute('data-view'),'volume');
  await desktop.getByRole('button',{name:'Дальше',exact:true}).click();
  await desktop.getByRole('heading',{name:'Русловые следы на сейсмическом разрезе'}).waitFor();
  assert.ok(await desktop.locator('#figures').isVisible());
  await desktop.getByRole('button',{name:'Увеличить рисунок'}).click();
  const dialog=desktop.getByRole('dialog');
  assert.ok(await dialog.isVisible());
  assert.ok(await dialog.locator('img').evaluate(image=>image.complete&&image.naturalWidth>300));
  await desktop.keyboard.press('Escape');
  assert.equal(await dialog.isVisible(),false);
  await desktop.getByRole('button',{name:'Дальше',exact:true}).click();
  await desktop.getByRole('heading',{name:'Куда ушёл Ганг'}).waitFor();
  assert.equal(await desktop.locator('#expedition-slot #study-name').innerText(),'Палеорусло Ганга');
  await desktop.getByRole('button',{name:'Вернуться в атлас'}).click();
  await desktop.locator('#study-home #study-name').waitFor();
  assert.equal(await desktop.locator('#study-name').innerText(),'Дацин');
  assert.equal(await stage.getAttribute('data-view'),'section');
  assert.equal(await slice.inputValue(),tourPosition);

  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,offline:true,reducedMotion:'reduce'});
  watch(mobile);
  await mobile.goto(file);
  assert.equal(await mobile.locator('#catalog-fold').evaluate(details=>details.open),false);
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await mobile.screenshot({path:path.join(build,'polish-mobile.png'),fullPage:true});
  await mobile.getByRole('button',{name:'Провести разрез'}).tap();
  assert.equal(await mobile.locator('#sweep').getAttribute('aria-pressed'),'false');
  assert.equal(await mobile.locator('#slice').inputValue(),'94');
  await mobile.getByRole('link',{name:'Начать экспедицию'}).tap();
  await mobile.getByRole('heading',{name:'Реки архея',exact:true}).waitFor();
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await mobile.getByRole('button',{name:/Моракот/}).tap();
  await mobile.getByRole('heading',{name:'Русловые следы на сейсмическом разрезе'}).waitFor();
  await mobile.getByRole('button',{name:'Увеличить рисунок'}).tap();
  assert.ok(await mobile.getByRole('dialog').isVisible());
  await mobile.getByRole('button',{name:'Закрыть',exact:true}).tap();
  assert.equal(await mobile.getByRole('dialog').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('Verified 3D default, live slice and inset, reduced motion, full-screen expedition, zoom, and state restoration on desktop and mobile.');
} finally {
  await browser.close();
}
