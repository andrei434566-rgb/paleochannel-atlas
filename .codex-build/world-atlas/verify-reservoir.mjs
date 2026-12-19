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
  const page=await browser.newPage({viewport:{width:1440,height:1050},offline:true,acceptDownloads:true});
  observe(page);
  await page.goto(file);
  assert.equal(await page.locator('#objects-total').innerText(),'34');
  await page.getByRole('link',{name:'Коллекторы',exact:true}).click();
  const panel=page.locator('[data-page=reservoir]');
  await panel.waitFor();
  const details=page.locator('#analog-details'),list=page.locator('#analog-list');
  const label=page.locator('#analog-title');
  assert.equal(await label.innerText(),'Кальчинское');
  assert.equal(await list.locator('li').count(),13);
  await panel.getByRole('button',{name:'Россия',exact:true}).click();
  assert.equal(await list.locator('li').count(),5);
  await list.getByRole('link',{name:/Палеорусла Волго-Урала/}).click();
  await waitForText(label,'Палеорусла Волго-Урала');
  assert.match(await details.innerText(),/18–22\s*%/);
  assert.match(await details.innerText(),/7–16\s*%/);
  assert.match(await details.innerText(),/Дороховского/);
  assert.equal(await details.locator('.analog-citations a').first().getAttribute('href'),
    'https://doi.org/10.31087/0016-7894-2019-3-67-85');
  await details.getByRole('link',{name:'Пример для Новокуйбышевска'}).click();
  const demo=page.locator('#samara-demo');
  await page.waitForURL(url=>url.hash==='#reservoir/volga-ural-visean/demo');
  assert.deepEqual(await demo.locator('.samara-net').allTextContents(),[
    'Прошло φ и k: 9 из 12 м.','Прошло φ и k: 4 из 12 м.','Прошло φ и k: 0 из 12 м.'
  ]);
  assert.match(await demo.innerText(),/По порогу Sw: 7 м · без данных Sw: 2 м/);
  await demo.screenshot({path:path.join(build,'novokuibyshevsk-demo.png')});
  await demo.locator('#samara-permeability').selectOption('50');
  assert.deepEqual(await demo.locator('.samara-net').allTextContents(),[
    'Прошло φ и k: 3 из 12 м.','Прошло φ и k: 0 из 12 м.','Прошло φ и k: 0 из 12 м.'
  ]);
  await panel.screenshot({path:path.join(build,'reservoir-russia.png')});
  await panel.getByRole('button',{name:'Добавить к участку'}).click();
  assert.ok(await panel.getByRole('button',{name:'Добавлен к участку'}).isDisabled());
  await panel.getByRole('button',{name:'Зарубежные',exact:true}).click();
  assert.equal(await list.locator('li').count(),8);
  await panel.locator('#analog-task').selectOption('properties');
  const search=panel.getByRole('searchbox');
  await search.fill('неукен');
  assert.equal(await list.locator('li').count(),1);
  assert.equal(await label.innerText(),'Муличинко');
  assert.match(await details.innerText(),/Аналог по обнажениям/);
  await search.fill('несуществующее месторождение');
  assert.match(await details.innerText(),/нет аналогов/);
  await page.goto(file+'#reservoir/uvat-core');
  await waitForText(label,'Уват');
  assert.match(await details.innerText(),/Северо-Тямкинская 224/);
  assert.match(await details.innerText(),/7,25 мД/);
  await details.getByRole('link',{name:'Сравнить измерения'}).click();
  const compare=page.locator('[data-page=compare]');
  await compare.waitFor();
  assert.equal(await page.locator('#metric-choice').inputValue(),'permeability');
  assert.equal(await page.locator('.metric-row').count(),3);
  assert.match(await page.locator('#metric-summary').innerText(),/логарифмическая/);
  assert.match(await page.locator('#metric-chart').innerText(),/329 мД/);
  assert.match(await page.locator('#metric-chart').innerText(),/0,01–2 мД/);
  await compare.screenshot({path:path.join(build,'reservoir-permeability.png')});

  await page.goto(file+'#reservoir/project');
  const project=page.locator('#reservoir-project'),results=page.locator('#project-results');
  await project.waitFor();
  assert.match(await project.innerText(),/Палеорусла Волго-Урала/);
  await project.getByLabel('Площадь и пласт').fill('Тестовый участок · Ю₄');
  await project.getByLabel('Статус: Геометрия песчаного тела',{exact:true}).selectOption('confirmed');
  assert.match(await results.innerText(),/Геометрия песчаного тела — укажите основание/);
  await project.getByLabel('Основание: Геометрия песчаного тела',{exact:true}).fill('Скважина А · 2200–2208 м');
  await project.getByLabel('Статус: Ловушка и покрышка',{exact:true}).selectOption('conflict');
  assert.match(await results.innerText(),/Подтверждено с основанием: 1 из 3/);
  assert.match(await results.innerText(),/Ловушка и покрышка — есть противоречие/);
  await project.getByText('Расчёт эффективной мощности по интервалам',{exact:true}).click();
  const screen=project.locator('#interval-screen'),screenResult=screen.locator('#interval-result');
  const rows=screen.getByLabel('Интервалы скважины',{exact:true});
  await screen.locator('#cutoff-porosity').fill('10');
  await screen.locator('#cutoff-perm').fill('0.1');
  await screen.locator('#cutoff-sw').fill('60');
  await rows.fill('2200\t2203\t14\t0,4\t50\n2202\t2206\t11\t0,2\t63');
  await screen.getByRole('button',{name:'Рассчитать'}).click();
  assert.match(await screen.getByRole('status').innerText(),/Перекрываются строки/);
  await rows.fill('Кровля\tПодошва\tПористость\tПроницаемость\tSw\n2200\t2203\t14\t0,4\t50\n2203\t2206\t8\t0,2\t20\n2208\t2210\t17\t0,2');
  await screen.getByRole('button',{name:'Рассчитать'}).click();
  assert.deepEqual(await screenResult.locator('dd').allTextContents(),['8 м','5 м','62,5 %','3 м','2 м']);
  await project.screenshot({path:path.join(build,'reservoir-project.png')});
  await page.reload();
  assert.equal(await project.getByLabel('Площадь и пласт').inputValue(),'Тестовый участок · Ю₄');
  assert.match(await results.innerText(),/Подтверждено с основанием: 1 из 3/);
  assert.deepEqual(await screenResult.locator('dd').allTextContents(),['8 м','5 м','62,5 %','3 м','2 м']);
  const started=page.waitForEvent('download');
  await project.getByRole('button',{name:'Скачать паспорт JSON'}).click();
  const downloaded=await started;
  const exported=JSON.parse(await readFile(await downloaded.path(),'utf8'));
  assert.equal(exported.area,'Тестовый участок · Ю₄');
  assert.equal(exported.evidence.find(finding=>finding.id==='geometry').evidenceStatus,'confirmed');
  assert.equal(exported.evidence.find(finding=>finding.id==='trap').evidenceStatus,'conflict');
  assert.equal(exported.analogs[0].id,'volga-ural-visean');
  assert.ok(exported.analogs[0].sources.length);
  assert.deepEqual(exported.intervals.calculation,{rows:3,gross:8,net:5,netToGross:.625,withSw:3,missingSw:2});
  await project.getByRole('button',{name:'Убрать аналог: Палеорусла Волго-Урала'}).click();
  assert.equal(await project.getByRole('link',{name:'Палеорусла Волго-Урала'}).count(),0);

  for(const width of [390,320]) {
    const mobile=await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true,offline:true});
    observe(mobile);
    await mobile.goto(file+'#reservoir/kovykta');
    await waitForText(mobile.locator('#analog-title'),'Ковыктинское');
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if(width===390) await mobile.locator('#analog-details').screenshot({path:path.join(build,'reservoir-mobile.png')});
    await mobile.getByRole('link',{name:'Открыть в атласе',exact:true}).tap();
    await waitForText(mobile.locator('#study-name'),'Ковыктинское');
    assert.equal(await mobile.locator('#scene').getAttribute('data-view'),'volume');
    await mobile.getByRole('link',{name:'Паспорт коллектора',exact:true}).tap();
    await waitForText(mobile.locator('#analog-title'),'Ковыктинское');
    await mobile.getByRole('link',{name:'Оценить участок',exact:true}).tap();
    await mobile.locator('#reservoir-project').waitFor();
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobile.goto(file+'#reservoir/volga-ural-visean/demo');
    await mobile.locator('#samara-demo').waitFor();
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await mobile.close();
  }
  assert.deepEqual(errors,[]);
  console.log('Verified 13 reservoir references, provenance, Russia/world filters, log-k comparison, project evidence, export, persistence, and offline mobile links.');
} finally {
  await browser.close();
}
