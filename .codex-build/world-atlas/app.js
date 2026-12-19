'use strict';
const data=JSON.parse(document.querySelector('#catalog-data').textContent);
const records=data.cases;
const byId=new Map(records.map(record=>[record.id,record]));
const collection=createCollection(records);
const colors={'Докембрий':'var(--arch)','Палеозой':'var(--palaeo)','Мезозой':'var(--meso)','Кайнозой':'var(--ceno)'};
const eras=['Все эпохи',...Object.keys(colors)];
const periodOptions=[
  ['Архей','Архей'],['Протерозой','Протерозой'],['Фанерозой','Фанерозой'],['Палеопротерозой','Палеопротерозой'],['Мезопротерозой','Мезопротерозой'],['Неопротерозой','Неопротерозой'],
  ['Кембрий','Кембрий'],['ордовик','Ордовик'],['Силур','Силур'],['Девон','Девон'],['Карбон','Карбон'],['Пермь','Пермь'],
  ['Триас','Триас'],['Юра','Юра'],['Мел','Мел'],['Палеоцен','Палеоцен'],['эоцен','Эоцен'],['Олигоцен','Олигоцен'],
  ['миоцен','Миоцен'],['плиоцен','Плиоцен'],['Плейстоцен','Плейстоцен'],['Голоцен','Голоцен']
];
const namesOfViews={plan:'2D-план',section:'Разрез',volume:'3D-модель',trace:'Трасса русла',figures:'Рисунки статьи'};
const phases={river:'Река',sand:'Песчаное тело',cover:'Под покровом'};
const metricNames={
  'channel-width':'Ширина русла','channel-length':'Протяжённость изученной трассы','belt-width':'Ширина руслового пояса',
  'body-width':'Ширина руслового тела','body-thickness':'Мощность руслового тела',
  'effective-thickness':'Эффективная толщина коллектора','channel-depth':'Глубина русла по разрезу',
  'surface-channel-depth':'Глубина по поверхностному рельефу','buried-incision-depth':'Глубина погребённого вреза',
  'porosity':'Пористость','permeability':'Проницаемость','gross-thickness':'Полная мощность горизонта',
  'effective-sand-fraction':'Коэффициент эффективной песчанистости',
  'thalweg-depth':'Глубина тальвега от поверхности','mud-thickness':'Мощность глинистого заполнения',
  'braid-bar-thickness':'Мощность сложных отмелей','floodplain-thickness':'Мощность глинистой поймы',
  'cross-set':'Мощность косослоистого набора','sinuosity':'Извилистость'
};
const $=selector=>document.querySelector(selector);
const query=$('#query'),interval=$('#interval'),resultList=$('#results'),resultCount=$('#result-count');
const study=$('#study');
const diagram=$('#diagram'),viewer=new RiverViewer(diagram,$('#inset-profile'));
const slice=$('#slice'),angle=$('#angle'),viewArea=$('#model-area');
const phaseGroup=$('#sediment-mode'),viewGroup=$('#view-mode');
const figures=$('#figures'),metricChoice=$('#metric-choice');
const surveys=createSurveyView(byId);
const reservoirWorkspace=createReservoirWorkspace(records);
let typeWorkspace;
const savedOnly=$('#only-saved'),shareDialog=$('#share-dialog'),shareUrl=$('#share-url');
let subset=records;
let record=null;
let activeEra='Все эпохи';
let currentPage='atlas';
let onlySaved=false;

function node(tag,value='',cls='') {
  const result=document.createElement(tag);
  result.textContent=value;
  if(cls) result.className=cls;
  return result;
}
function link(text,url) {
  const a=node('a',text);
  a.href=url;
  a.target='_blank';
  a.rel='noopener';
  return a;
}
function pressable(text,action,pressed=false) {
  const b=node('button',text,'chip');
  b.type='button';
  b.setAttribute('aria-pressed',String(pressed));
  b.addEventListener('click',action);
  return b;
}
function paintSaveButton(button) {
  const id=button.dataset.saveCase;
  const saved=collection.has(id);
  button.setAttribute('aria-pressed',String(saved));
  button.setAttribute('aria-label',(saved?'Убрать из подборки: ':'Сохранить в подборку: ')+byId.get(id).name);
  button.textContent=saved?'★ В подборке':'☆ В подборку';
}
function saveButton(item) {
  const button=node('button','','button light save-case');
  button.type='button';
  button.dataset.saveCase=item.id;
  button.addEventListener('click',()=>{
    const stored=collection.toggle(item.id);
    if(onlySaved&&currentPage==='atlas'&&!collection.has(item.id)) {
      const inMap=button.closest('.map-inspector');
      updateCatalog();
      if(!button.isConnected) {
        if(inMap) $('#map-title').focus({preventScroll:true});
        else {
          $('#catalog-fold').open=true;
          savedOnly.focus({preventScroll:true});
        }
      }
    }
    refreshSelection();
    announce((collection.has(item.id)?'Добавлено в подборку: ':'Удалено из подборки: ')+item.name+
      (stored?'':'. Сохранение в браузере недоступно, подборку можно скачать в JSON.'));
  });
  paintSaveButton(button);
  return button;
}
function recordHash(...parts) {
  return '#atlas/'+parts.join('/');
}
function openShareDialog(item) {
  const address=new URL(location.href);
  address.hash=recordHash(item.id,viewer.view,viewer.phase,viewer.slice,viewer.angle,Math.round(viewer.tilt));
  shareUrl.value=address.href;
  $('#share-status').textContent='';
  shareDialog.showModal();
  shareUrl.focus();
  shareUrl.select();
}
$('#copy-share').addEventListener('click',async()=>{
  const message=$('#share-status');
  try {
    await navigator.clipboard.writeText(shareUrl.value);
    message.textContent='Ссылка скопирована.';
  } catch {
    shareUrl.focus();
    shareUrl.select();
    message.textContent='Адрес выделен. Скопируйте его через Ctrl+C или меню браузера.';
  }
});
function addOption(dropdown,value,label) {
  const option=node('option',label);
  option.value=value;
  dropdown.append(option);
}
function normalize(s) {
  return s.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
}
function timeMatches(item,value) {
  if(!value) return true;
  if(value==='Фанерозой') return item.era!=='Докембрий';
  const term=normalize(value);
  const periods=normalize(item.period).split('/').map(s=>s.trim());
  if(periods.includes(term)) return true;
  return normalize(item.interval).split(/[\s—–]+/).includes(term);
}
function metricText(metric) {
  const {min,max,unit,bound}=metric;
  let value;
  if(min===null) value='≤ '+formatNumber(max);
  else if(max===null) value=(bound==='exclusive'?'> ':'≥ ')+formatNumber(min);
  else if(min===max) value=(metric.basis.includes('приблизительн')||metric.basis.includes('оценка по профилям')?'≈ ':'')+formatNumber(min);
  else value=formatNumber(min)+'–'+formatNumber(max);
  return value+(unit?' '+unit:'');
}

$('#objects-total').textContent=records.length;
$('#scope').textContent=data.scopeDescription;
$('#ics-source').href=data.chronostratigraphy;
$('#uvat-source').href=byId.get('kalch').sources[0].url;
addOption(interval,'','Все геологические интервалы');
for(const [value,label] of periodOptions) addOption(interval,value,label);
const eraButtons=new Map();
for(const era of eras) {
  const b=pressable(era,()=>{
    activeEra=era;
    updateCatalog();
  },era===activeEra);
  eraButtons.set(era,b);
  $('#era-filter').append(b);
}

const rulers=$('#age-rulers');
const scales=[
  {label:'История Земли',start:4567,years:[4567,2500,538.8,0],bands:[
    [4567,4031,'Гадей','#ccd9ce',null],[4031,2500,'Архей','#71437e','Архей'],
    [2500,538.8,'Протерозой','#534d82','Протерозой'],[538.8,0,'Фанерозой','#2b6a55','Фанерозой']
  ]},
  {label:'Фанерозой',start:538.8,years:[538.8,251.902,66,0],bands:[
    [538.8,251.902,'Палеозой','#15685a','Палеозой'],[251.902,66,'Мезозой','#9a4c28','Мезозой'],
    [66,0,'Кайнозой','#3d6097','Кайнозой']
  ]}
];
const ageMarks=[];
for(const scale of scales) {
  const item=node('div','','age-ruler');
  const bar=node('div','','age-bar');
  const pct=age=>100*(scale.start-age)/scale.start;
  for(const [older,younger,label,color,key] of scale.bands) {
    const selectTime=()=>{
      query.value='';
      activeEra=colors[key]?key:eras[0];
      interval.value=colors[key]?'':key;
      updateCatalog();
    };
    const band=key?node('button','','age-band'):node('span','','age-band inactive');
    if(key) {
      band.type='button';
      band.setAttribute('aria-label','Период на шкале: '+label);
      band.addEventListener('click',selectTime);
    }
    if(pct(younger)-pct(older)<15) band.classList.add('short');
    band.append(node('span',label));
    band.style.setProperty('--shade',color);
    band.style.left=pct(older)+'%';
    band.style.width=(pct(younger)-pct(older))+'%';
    bar.append(band);
  }
  for(const age of scale.years) {
    const tick=node('span',formatNumber(age),'age-index');
    tick.style.left=pct(age)+'%';
    if(age===scale.start) tick.style.transform='none';
    if(age===0) tick.style.transform='translateX(-100%)';
    bar.append(tick);
  }
  const marker=node('span','','age-mark');
  marker.setAttribute('aria-hidden','true');
  bar.append(marker);
  ageMarks.push({scale,marker,pct});
  item.append(node('strong',scale.label),bar);
  rulers.append(item);
}
function markTime(item) {
  const mid=item?(item.age.olderMa+item.age.youngerMa)/2:Infinity;
  for(const {scale,marker,pct} of ageMarks) {
    marker.hidden=mid>scale.start;
    if(!marker.hidden) marker.style.left=pct(mid)+'%';
  }
}

function updateCatalog(preferred=record?.id) {
  const search=normalize(query.value);
  const terms=search?search.split(/\s+/):[];
  subset=records.filter(item=>{
    const fields=normalize([item.name,item.region,item.era,item.period,item.interval,item.riverStyle,item.evidence].join(' '));
    return (!onlySaved||collection.has(item.id))&&(activeEra===eras[0]||item.era===activeEra)&&
      timeMatches(item,interval.value)&&terms.every(word=>fields.includes(word));
  });
  resultCount.textContent=subset.length+' / '+records.length;
  savedOnly.setAttribute('aria-pressed',String(onlySaved));
  for(const [era,b] of eraButtons) b.setAttribute('aria-pressed',String(activeEra===era));
  resultList.replaceChildren(...subset.map(item=>{
    const li=node('li');
    const b=pressable('',()=>{
      selectRecord(item.id,true);
    });
    b.className='result';
    b.dataset.id=item.id;
    b.dataset.saved=String(collection.has(item.id));
    b.style.setProperty('--era',colors[item.era]);
    b.append(node('strong',item.name),node('span',item.interval+' · '+item.region.split(' · ')[0]));
    li.append(b);
    return li;
  }));
  const next=subset.find(item=>item.id===preferred)??subset[0];
  if(next) selectRecord(next.id);
  else {
    record=null;
    markTime(null);
    study.hidden=true;
    $('#empty-state').hidden=false;
    $('#empty-state').textContent=onlySaved&&collection.size===0?
      'Подборка пока пуста. Снимите фильтр «Только подборка», чтобы выбрать объекты.':
      'Измените поиск или фильтры, чтобы показать объекты.';
    atlasMap.update(subset,record);
  }
}
query.addEventListener('input',()=>updateCatalog());
interval.addEventListener('change',()=>updateCatalog());
savedOnly.addEventListener('click',()=>{
  onlySaved=!onlySaved;
  updateCatalog();
});

const atlasMap=createAtlasMap(colors,id=>selectRecord(id),id=>{
  viewer.view='volume';
  selectRecord(id,true);
},saveButton);

function selectRecord(id,focus=false) {
  const item=byId.get(id);
  if(!item) return;
  stopSweep();
  record=item;
  markTime(item);
  study.hidden=false;
  $('#empty-state').hidden=true;
  resultList.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===id)));
  atlasMap.update(subset,record);
  viewer.setRecord(item);
  const top=node('div','','study-head');
  top.style.setProperty('--era',colors[item.era]);
  const labels=node('div');
  const heading=node('h2',item.name);
  heading.id='study-name';
  heading.tabIndex=-1;
  labels.append(node('p',item.interval,'geotime'),heading,node('p',item.region,'study-loc'));
  const locate=node('button','Показать на карте','study-map-link');
  locate.type='button';
  locate.addEventListener('click',()=>{
    atlasMap.locate(item);
    $('#map-title').scrollIntoView({block:'start'});
    $('#map-title').focus({preventScroll:true});
  });
  const tools=node('div','','study-actions');
  const share=node('button','Ссылка на вид','button light');
  share.type='button';
  share.addEventListener('click',()=>openShareDialog(item));
  tools.append(saveButton(item),share,locate);
  labels.append(tools);
  const age=node('p',item.age.label,'age');
  age.append(node('span',item.age.basis,'age-source'));
  top.append(labels,age);
  $('#study-header').replaceChildren(top);
  renderRecord();
  if(viewer.view==='figures'&&!publishedFigures[id]) viewer.view='plan';
  if(viewer.view==='trace'&&!item.survey) viewer.view='volume';
  renderFigures();
  updateViewer();
  if(focus) {
    study.scrollIntoView({block:'start'});
    heading.focus({preventScroll:true});
  }
}

function openLinkedRecord(id,[mode,phase,position,azimuth,tilt]) {
  if(!byId.has(id)) return;
  if(!subset.some(item=>item.id===id)) {
    activeEra=eras[0];
    onlySaved=false;
    query.value='';
    interval.value='';
    updateCatalog(id);
  }
  if(Object.hasOwn(namesOfViews,mode)) viewer.view=mode;
  if(Object.hasOwn(phases,phase)) viewer.phase=phase;
  if(/^\d+$/.test(position??'')) setSlice(Number(position));
  if(/^-?\d{1,3}$/.test(azimuth??'')) setAngle(clip(Number(azimuth),-180,180));
  if(/^\d{1,2}$/.test(tilt??'')) viewer.tilt=clip(Number(tilt),20,65);
  selectRecord(id,true);
}
function renderRecord() {
  const summary=$('#record');
  const measurements=node('dl','','metrics');
  for(const metric of record.metrics) {
    const row=node('div');
    row.append(node('dt',metric.label),node('dd',metricText(metric)),node('small',metric.basis+' · '+metric.locator));
    measurements.append(row);
  }
  const sources=node('ul');
  for(const source of record.sources) {
    const li=node('li');
    li.append(link(source.title,source.url),node('p',source.locator,'small'));
    sources.append(li);
  }
  summary.replaceChildren(
    node('h3',record.evidence),node('p',record.summary),node('p',record.riverStyle,'small'),
    node('h3','Опубликованные значения'),
    record.metrics.length?measurements:node('p','Численные измерения в эту карточку пока не внесены.','small'),
    node('p',record.limits,'small'),node('h3','Источники'),sources
  );
  if(record.id==='ganges') {
    const fieldLink=node('a','Открыть скважины и измерения','button field-entry');
    fieldLink.href='#field';
    summary.append(fieldLink);
  }
  if(record.reservoir) {
    const reservoirLink=node('a','Паспорт коллектора','button field-entry');
    reservoirLink.href='#reservoir/'+record.id;
    summary.append(reservoirLink);
  }
}

const phaseButtons=new Map(Object.entries(phases).map(([key,label])=>{
  const b=pressable(label,()=>{
    viewer.phase=key;
    updateViewer();
  });
  phaseGroup.append(b);
  return [key,b];
}));
const viewButtons=new Map(Object.entries(namesOfViews).map(([key,label])=>{
  const b=pressable(label,()=>{
    viewer.view=key;
    updateViewer();
  });
  viewGroup.append(b);
  return [key,b];
}));

function renderFigures() {
  const available=publishedFigures[record.id]??[];
  figures.replaceChildren(...available.map(source=>{
    const graphic=node('figure');
    const img=node('img');
    img.src=source.asset;img.alt=source.alt;
    const caption=node('figcaption',source.caption+' ');
    caption.append(link('Оригинал',source.url),document.createTextNode(' · '),link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'));
    const zoom=node('button','','figure-thumb');
    zoom.type='button';
    zoom.setAttribute('aria-label','Увеличить рисунок');
    zoom.addEventListener('click',()=>enlargeFigure(source));
    zoom.append(img);
    graphic.append(zoom,caption);
    return graphic;
  }));
}
function updateViewer() {
  const showingFigures=viewer.view==='figures';
  const showingTrace=viewer.view==='trace';
  const showingModel=!showingFigures&&!showingTrace;
  if(!showingModel) stopSweep();
  for(const [key,b] of viewButtons) {
    b.hidden=(key==='figures'&&!publishedFigures[record.id])||(key==='trace'&&!record.survey);
    b.setAttribute('aria-pressed',String(key===viewer.view));
  }
  for(const [key,b] of phaseButtons) b.setAttribute('aria-pressed',String(key===viewer.phase));
  phaseGroup.hidden=!showingModel;
  viewArea.hidden=!showingModel;
  figures.hidden=!showingFigures;
  surveys.setRecord(record,showingTrace);
  const volume=viewer.view==='volume';
  $('#scene').dataset.view=viewer.view;
  $('#scene-phase').textContent=phases[viewer.phase];
  $('.scene-meta').hidden=!volume;
  $('#inset').hidden=!volume;
  $('#angle-group').hidden=!volume;
  $('#default-view').hidden=!volume;
  diagram.classList.toggle('rotatable',volume);
  diagram.tabIndex=volume?0:-1;
  const alt=volume?'Трёхмерная модель и плоскость разреза. Стрелки поворачивают модель.':viewer.view==='plan'?'Двумерный план руслового тела и линия разреза А–А′.':'Поперечный разрез А–А′ через русловое тело.';
  diagram.setAttribute('aria-label',alt);
  const legend=$('#legend');
  legend.replaceChildren(...sceneMaterials().map(material=>{
    const entry=node('span');
    const mark=node('i');
    mark.setAttribute('aria-hidden','true');
    mark.style.setProperty('--swatch',material.color);
    entry.append(mark,document.createTextNode(material.label));
    return entry;
  }));
  let note='Учебная модель. Геометрия и размеры условны.';
  if(record.id==='daqing') note='Учебная модель. Масштаб русла опирается на оценки ≈100 м и ≈5 м по разрезам. Траектория условная, вертикаль увеличена.';
  if(record.id==='ganges') note='Учебная модель. Ширина 1350 м взята как середина диапазона 1000–1700 м. Глубина тальвега ≈20 м от поверхности под покровом. Вертикаль увеличена.';
  if(record.id==='ahramat') note='Учебная модель. 450 м и 5 м — середины опубликованных диапазонов ширины и глубины по поверхностному рельефу. Форма и покров условны, вертикаль увеличена.';
  if(viewer.view==='plan'&&viewer.covered) note+=' Пунктир показывает границы погребённого тела.';
  $('#model-note').textContent=note;
  $('#slice-label').textContent=viewer.slice+'%';
  viewer.schedule();
}
function sceneMaterials() {
  if(viewer.view==='section') {
    const types=[viewer.covered?'cap':'plain',viewer.phase==='river'?'water':'sand'];
    if(viewer.covered&&viewer.model.mudKind) types.push('mud');
    return [...types,'bed','low'].map(type=>materials[type]);
  }
  const types=viewer.phase==='river'?['plain','water','sand']:viewer.covered?
    (viewer.model.mudKind?['cap','sand','mud','bed']:['cap','sand','bed']):['plain','sand','bed'];
  return types.map(type=>materials[type]);
}
$('#model-png').addEventListener('click',()=>{
  if(!record||viewer.view==='figures') return;
  const camera=viewer.view==='volume'?' · Поворот '+viewer.angle+'°':'';
  const source=record.sources[0];
  downloadSnapshot({
    title:record.name,
    subtitle:namesOfViews[viewer.view]+' · '+phases[viewer.phase]+' · А–А′ '+viewer.slice+'%'+camera,
    notes:[$('#model-note').textContent,'Источник карточки: '+source.title,source.url],
    legend:sceneMaterials(),
    draw:(context,width,height)=>viewer.exportScene(context,width,height),
    filename:record.name+' — '+namesOfViews[viewer.view]+'.png'
  });
});

const sweep=$('#sweep');
let sweepFrame=0;
function setSlice(value) {
  viewer.slice=clip(Math.round(value),Number(slice.min),Number(slice.max));
  slice.value=String(viewer.slice);
  $('#slice-label').textContent=viewer.slice+'%';
  viewer.schedule();
}
function stopSweep() {
  cancelAnimationFrame(sweepFrame);
  sweepFrame=0;
  sweep.textContent='Провести разрез';
  sweep.setAttribute('aria-pressed','false');
}
sweep.addEventListener('click',()=>{
  if(sweepFrame) {
    stopSweep();
    return;
  }
  const first=Number(slice.min),last=Number(slice.max);
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setSlice(viewer.slice===last?first:last);
    return;
  }
  const started=performance.now();
  setSlice(first);
  sweep.textContent='Пауза';
  sweep.setAttribute('aria-pressed','true');
  const advance=now=>{
    const progress=clip((now-started)/4800,0,1);
    setSlice(mix(first,last,progress));
    if(progress<1) sweepFrame=requestAnimationFrame(advance);
    else stopSweep();
  };
  sweepFrame=requestAnimationFrame(advance);
});
slice.addEventListener('input',()=>{
  stopSweep();
  setSlice(Number(slice.value));
});
$('#open-section').addEventListener('click',()=>{
  viewer.view='section';
  updateViewer();
  viewButtons.get('section').focus();
});
const figureDialog=$('#figure-dialog');
$('#close-figure').addEventListener('click',()=>figureDialog.close());
figureDialog.addEventListener('click',event=>{
  if(event.target===figureDialog) figureDialog.close();
});
function enlargeFigure(source) {
  const picture=$('#enlarged-figure');
  picture.src=source.asset;
  picture.alt=source.alt;
  $('#enlarged-caption').textContent=source.caption;
  figureDialog.showModal();
}

function setAngle(value) {
  const rounded=Math.round(value);
  viewer.angle=rounded>=-180&&rounded<=180?rounded:((rounded+540)%360)-180;
  angle.value=String(viewer.angle);
  viewer.schedule();
}
angle.addEventListener('input',()=>setAngle(Number(angle.value)));
$('#default-view').addEventListener('click',()=>{
  viewer.tilt=34;
  setAngle(25);
});
diagram.addEventListener('keydown',event=>{
  if(viewer.view!=='volume') return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight') {
    event.preventDefault();
    setAngle(viewer.angle+(event.key==='ArrowLeft'?-10:10));
  }
});
function selectCutAt(clientX) {
  const area=diagram.getBoundingClientRect();
  const fraction=(clientX-area.left-planPadding)/(area.width-planPadding*2);
  setSlice(100*fraction);
}
diagram.addEventListener('pointerdown',event=>{
  if(!event.isPrimary||event.button!==0) return;
  if(viewer.view==='plan') {
    stopSweep();
    diagram.setPointerCapture(event.pointerId);
    viewer.drag={id:event.pointerId,mode:'slice'};
    selectCutAt(event.clientX);
    return;
  }
  if(viewer.view!=='volume') return;
  diagram.setPointerCapture(event.pointerId);
  viewer.drag={id:event.pointerId,mode:'rotate',x:event.clientX,y:event.clientY,angle:viewer.angle,tilt:viewer.tilt};
});
diagram.addEventListener('pointermove',event=>{
  const drag=viewer.drag;
  if(drag?.id!==event.pointerId) return;
  if(drag.mode==='slice') {
    selectCutAt(event.clientX);
    return;
  }
  viewer.tilt=clip(drag.tilt+(event.clientY-drag.y)*.22,20,65);
  setAngle(drag.angle+(event.clientX-drag.x)*.75);
});
diagram.addEventListener('lostpointercapture',()=>{viewer.drag=null;});

const measured=records.flatMap(item=>item.metrics.map(metric=>({item,metric})));
const compareAll=$('#compare-all'),compareSaved=$('#compare-saved');
const selectionChoice=$('#selection-choice'),selectionAdd=$('#selection-add');
const selectionStatus=$('#selection-status');
let comparisonScope='all';
const comparisonMetric={all:'channel-width',saved:''};

function renderSelection() {
  const items=collection.items();
  const list=$('#selection-list');
  list.replaceChildren(...items.map(item=>{
    const li=node('li');
    const entry=node('a',item.name);
    entry.href=recordHash(item.id);
    const remove=node('button','×','selection-remove');
    remove.type='button';
    remove.setAttribute('aria-label','Убрать из подборки: '+item.name);
    remove.addEventListener('click',()=>{
      const stored=collection.toggle(item.id);
      if(onlySaved) updateCatalog();
      refreshSelection();
      selectionChoice.focus();
      selectionStatus.textContent='Удалено: '+item.name+
        (stored?'':'. Для сохранения скачайте JSON.');
    });
    li.append(entry,remove);
    return li;
  }));
  const previous=selectionChoice.value;
  selectionChoice.replaceChildren();
  const available=records.filter(item=>!collection.has(item.id));
  for(const item of available) addOption(selectionChoice,item.id,item.name);
  if(available.some(item=>item.id===previous)) selectionChoice.value=previous;
  selectionChoice.disabled=!available.length;
  selectionAdd.disabled=!available.length;
  $('#selection-export').disabled=!items.length;
  $('#selection-map').hidden=!items.length;
}
function refreshSelection() {
  $('#saved-count').textContent=collection.size;
  $('#compare-saved-count').textContent=collection.size;
  $('#open-selection').hidden=!collection.size;
  document.querySelectorAll('[data-save-case]').forEach(paintSaveButton);
  resultList.querySelectorAll('.result').forEach(button=>{
    button.dataset.saved=String(collection.has(button.dataset.id));
  });
  renderSelection();
  if(currentPage==='compare') renderComparison();
}
selectionAdd.addEventListener('click',()=>{
  const id=selectionChoice.value;
  if(!byId.has(id)||collection.has(id)) return;
  const stored=collection.toggle(id);
  if(onlySaved) updateCatalog();
  refreshSelection();
  selectionStatus.textContent='Добавлено: '+byId.get(id).name+
    (stored?'':'. Для сохранения скачайте JSON.');
});
$('#selection-export').addEventListener('click',()=>downloadJSON(collection.export(),'Подборка палеорусел.json'));
const selectionFile=$('#selection-file');
$('#selection-import').addEventListener('click',()=>selectionFile.click());
selectionFile.addEventListener('change',async()=>{
  const file=selectionFile.files[0];
  selectionFile.value='';
  if(!file) return;
  try {
    const {added,unknown,stored}=collection.merge(JSON.parse(await file.text()));
    if(onlySaved) updateCatalog();
    refreshSelection();
    selectionStatus.textContent='Добавлено из файла: '+added+'.'+
      (unknown?' Не найдено в каталоге: '+unknown+'.':'')+(stored?'':' Для сохранения скачайте JSON.');
  } catch {
    selectionStatus.textContent='Не удалось загрузить подборку. Выберите JSON, скачанный из раздела «Моя подборка».';
  }
});
function setComparisonScope(scope,preferred) {
  comparisonScope=scope;
  if(Object.hasOwn(metricNames,preferred)) comparisonMetric[scope]=preferred;
  compareAll.setAttribute('aria-pressed',String(scope==='all'));
  compareSaved.setAttribute('aria-pressed',String(scope==='saved'));
  $('#selection-panel').hidden=scope!=='saved';
  renderComparison();
}
compareAll.addEventListener('click',()=>{location.hash='#compare';});
compareSaved.addEventListener('click',()=>{location.hash='#compare/saved';});
function niceMaximum(value) {
  if(!(value>0)) return 1;
  const magnitude=Math.pow(10,Math.floor(Math.log10(value)));
  const steps=[1,2,2.5,5,10];
  return steps.find(step=>step*magnitude>=value)*magnitude;
}
function renderComparison() {
  const saved=comparisonScope==='saved';
  const uvat=$('.compare-uvat');
  uvat.hidden=true;
  const pool=saved?measured.filter(({item})=>collection.has(item.id)):measured;
  const available=new Map();
  for(const [kind,label] of Object.entries(metricNames)) {
    const matched=new Set(pool.filter(({metric})=>metric.kind===kind).map(({item})=>item.id));
    if(matched.size) available.set(kind,label+(saved?' · '+matched.size:''));
  }
  metricChoice.replaceChildren();
  for(const [kind,label] of available) addOption(metricChoice,kind,label);
  const chart=$('#metric-chart'),summary=$('#metric-summary');
  metricChoice.disabled=!available.size;
  if(!available.size) {
    addOption(metricChoice,'','Нет доступных измерений');
    chart.replaceChildren();
    summary.textContent=collection.size?'В подборке пока нет объектов с численными измерениями.':
      'Добавьте объекты в подборку, чтобы сравнить их измерения.';
    $('#metric-note').hidden=true;
    return;
  }
  const preferred=comparisonMetric[comparisonScope];
  if(available.has(preferred)) metricChoice.value=preferred;
  comparisonMetric[comparisonScope]=metricChoice.value;
  uvat.hidden=metricChoice.value!=='effective-thickness'||(saved&&!collection.has('kalch'));
  const selected=pool.filter(({metric})=>metric.kind===metricChoice.value);
  const unit=selected[0]?.metric.unit??'';
  const bounds=selected.flatMap(({metric})=>[metric.min,metric.max]).filter(value=>value!==null);
  const logarithmic=metricChoice.value==='permeability'&&bounds.every(value=>value>0);
  const lowPower=logarithmic?Math.floor(Math.log10(Math.min(...bounds))):0;
  const highPower=logarithmic?Math.max(lowPower+1,Math.ceil(Math.log10(Math.max(...bounds)*1.04))):0;
  const floor=logarithmic?10**lowPower:0;
  const ceiling=logarithmic?10**highPower:niceMaximum(Math.max(...bounds)*1.04);
  const fraction=value=>logarithmic?(Math.log10(value)-lowPower)/(highPower-lowPower):value/ceiling;
  const tickValues=logarithmic?Array.from({length:highPower-lowPower+1},(_,i)=>10**(lowPower+i)):
    Array.from({length:5},(_,i)=>ceiling*i/4);
  const axis=node('div','','metric-axis');
  const ticks=node('div','','axis-ticks');
  for(const [index,value] of tickValues.entries()) {
    const tick=node('span',formatNumber(value));
    tick.style.left=(fraction(value)*100)+'%';
    tick.style.transform=index===0?'none':index===tickValues.length-1?'translateX(-100%)':'translateX(-50%)';
    ticks.append(tick);
  }
  axis.append(node('span','Объект'),ticks,node('span',unit?'Значение, '+unit:'Значение'));
  const rows=selected.map(({item,metric})=>{
    const row=node('div','','metric-row');
    row.style.setProperty('--era',colors[item.era]);
    const head=node('div');
    const entry=node('a',item.name);
    entry.href=recordHash(item.id);
    head.append(entry,node('p',metric.label));
    const track=node('div','','value-track');
    track.setAttribute('aria-hidden','true');
    const min=metric.min??floor,max=metric.max??ceiling;
    const flag=metric.min===null?'bound-left':metric.max===null?'bound-right':min===max?'point':'';
    const bar=node('div','','value-bar '+flag);
    bar.style.left=(fraction(min)*100)+'%';
    bar.style.width=((fraction(max)-fraction(min))*100)+'%';
    track.append(bar);
    const value=node('div');
    const locator=node('p',metric.locator+' · ','metric-locator');
    const source=item.sources[metric.sourceIndex];
    locator.append(link(source.title,source.url));
    value.append(node('p',metricText(metric),'numeric'),node('p',metric.basis),locator);
    row.append(head,track,value);
    return row;
  });
  summary.replaceChildren(node('p','Записей с этой величиной: '+selected.length));
  if(metricChoice.value==='channel-length') {
    summary.append(node('p','Величины относятся к изученным участкам. Охват наблюдений в работах различается.','small'));
  }
  if(['porosity','permeability','effective-thickness'].includes(metricChoice.value)) {
    const context='Сверьте методику, пласт, тип оценки и масштаб выборки перед переносом значений.';
    summary.append(node('p',(logarithmic?'Шкала проницаемости логарифмическая. ':'')+context,'small'));
  }
  if(saved) {
    const matched=new Set(selected.map(({item})=>item.id));
    const missing=collection.items().filter(item=>!matched.has(item.id));
    if(missing.length) summary.append(node('p','Величина отсутствует: '+missing.map(item=>item.name).join(', '),'small'));
  }
  $('#metric-note').hidden=false;
  chart.replaceChildren(axis,...rows);
}
metricChoice.addEventListener('change',()=>{
  comparisonMetric[comparisonScope]=metricChoice.value;
  renderComparison();
});

$('#download').addEventListener('click',()=>downloadJSON(data,'Каталог палеорусел.json'));
const pages=[...document.querySelectorAll('[data-page]')];
const nav=[...document.querySelectorAll('[data-route]')];
const stops=[
  {
    id:'moodies',title:'Реки архея',view:'volume',phase:'river',slice:91,
    caption:'Около 3,22 млрд лет назад в районе Барбертона уже существовали песчано-галечные реки. В обнажениях группы Мудис сохранились следы разветвлённых русел.'
  },
  {
    id:'daqing',title:'Как скважины возвращают форму русла',view:'volume',phase:'sand',slice:80,
    caption:'В Дацине данные 270 скважин помогли реконструировать пояс меандров. Передвиньте разрез А–А′, чтобы увидеть, как меняется положение песчаного тела в модели.'
  },
  {
    id:'moragot',title:'Русловые следы на сейсмическом разрезе',view:'figures',phase:'cover',slice:79,
    caption:'В бассейне Паттани сейсмика показала русловые пояса шириной от 200 до 3000 м. Откройте рисунок, чтобы рассмотреть границы на разрезе.'
  },
  {
    id:'ganges',title:'Куда ушёл Ганг',view:'section',phase:'cover',slice:72,
    caption:'Около 2500 лет назад Ганг оставил это русло. Под глинистым заполнением сохранилось песчаное ложе. Рядом с моделью можно открыть разрез по скважинам.'
  }
];
const routeSteps=$('#story-stops');
const earlier=$('#story-prev'),later=$('#story-next');
const fullButton=$('#fullscreen');
let atlasState=null;
let currentStop=-1;
for(const [index,stop] of stops.entries()) {
  const item=byId.get(stop.id);
  const b=node('button','','story-stop');
  b.type='button';
  b.append(node('strong',item.name),node('span',item.interval));
  b.addEventListener('click',()=>goToStop(index));
  routeSteps.append(b);
}
function goToStop(index) {
  if(index<0) return;
  location.hash=index<stops.length?'expedition/'+stops[index].id:'atlas';
}
earlier.addEventListener('click',()=>goToStop(currentStop-1));
later.addEventListener('click',()=>goToStop(currentStop+1));
fullButton.hidden=!document.fullscreenEnabled;
fullButton.addEventListener('click',async()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    $('#fullscreen-status').textContent='';
  } catch {
    $('#fullscreen-status').textContent='Браузер не смог переключить полноэкранный режим.';
  }
});
document.addEventListener('fullscreenchange',()=>{
  fullButton.textContent=document.fullscreenElement?'Выйти из полного экрана':'На весь экран';
});

function expedition(key) {
  if(!atlasState) {
    atlasState={selected:record?.id,view:viewer.view,phase:viewer.phase,slice:viewer.slice,
      angle:viewer.angle,tilt:viewer.tilt};
    $('#expedition-slot').append(study);
  }
  const found=stops.findIndex(stop=>stop.id===key);
  const index=found<0?0:found;
  const stop=stops[index];
  currentStop=index;
  $('#story-progress').textContent='Остановка '+(index+1)+' из '+stops.length;
  const heading=$('#expedition-title');
  heading.textContent=stop.title;
  $('#story-description').textContent=stop.caption;
  Array.from(routeSteps.children).forEach((button,i)=>{
    if(i===index) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
  });
  earlier.disabled=index===0;
  later.textContent=index===stops.length-1?'Вернуться в атлас':'Дальше';
  viewer.view=stop.view;
  viewer.phase=stop.phase;
  viewer.tilt=34;
  setSlice(stop.slice);
  setAngle(25);
  selectRecord(stop.id);
  heading.focus({preventScroll:true});
}
function restoreAtlas() {
  if(!atlasState) return;
  $('#study-home').append(study);
  const {selected,view,phase,slice:position,angle:azimuth,tilt}=atlasState;
  atlasState=null;
  currentStop=-1;
  viewer.view=view;
  viewer.phase=phase;
  viewer.tilt=tilt;
  setSlice(position);
  setAngle(azimuth);
  updateCatalog(selected);
}
function showPage(next) {
  const [route,key,...settings]=next.split('/');
  const page=pages.some(p=>p.dataset.page===route)?route:'atlas';
  const changed=currentPage!==page;
  if(changed) stopSweep();
  currentPage=page;
  for(const element of pages) element.hidden=element.dataset.page!==page;
  for(const item of nav) {
    if(item.dataset.route===page) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  if(page==='expedition') {
    window.scrollTo(0,0);
    expedition(key);
    return;
  }
  restoreAtlas();
  if(changed) window.scrollTo(0,0);
  if(page==='atlas') {
    atlasMap.update(subset,record);
    viewer.schedule();
    if(route==='map-title'&&key==='saved') {
      onlySaved=true;
      activeEra=eras[0];
      query.value='';
      interval.value='';
      updateCatalog();
      atlasMap.resetView();
      $('#map-title').scrollIntoView({block:'start'});
      $('#map-title').focus({preventScroll:true});
    } else if(route==='atlas'&&key) openLinkedRecord(key,settings);
  }
  if(page==='compare') setComparisonScope(key==='saved'?'saved':'all',settings[0]);
  if(page==='types') {
    typeWorkspace??=createTypeWorkspace($('#type-page'),channelTypes,byId);
    typeWorkspace.show(key,settings[0]);
  }
  if(page==='reservoir') reservoirWorkspace.show(key,settings[0]);
}
window.addEventListener('hashchange',()=>{
  if(location.hash!=='#main') showPage(location.hash.slice(1));
});
if(window.matchMedia('(max-width:680px)').matches) $('#catalog-fold').open=false;
updateCatalog('daqing');
refreshSelection();
renderComparison();
showPage(location.hash.slice(1));
