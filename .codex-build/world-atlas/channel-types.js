function createTypeWorkspace(root, data, catalog) {
  const names=new Map(data.groups);
  const index=new Map(data.types.map(item=>[item.id,item]));
  const land=new Path2D();
  for(const polygon of atlasLand) {
    for(const ring of polygon) {
      land.moveTo(ring[0],ring[1]);
      for(let i=2;i<ring.length;i+=2) land.lineTo(ring[i],ring[i+1]);
      land.closePath();
    }
  }
  let selected=data.types[0],group='',drawing=null,map=null,models=null,currentView=null;
  const typeRoute=(id,view=currentView)=>{
    const section=view==='evidence'&&id!=='river-delta'?'models':view;
    return '#types/'+id+(['models','evidence'].includes(section)?'/'+section:'');
  };
  const header=node('header','','type-header');
  const title=node('div');
  title.append(node('h2','Типы русел и дельт'),node('p','Формы современных рек и дельт, их древние аналоги и признаки, которые сохраняются в разрезе.'));
  const save=node('button','Скачать типологию','button light');
  save.type='button';
  save.addEventListener('click',()=>downloadJSON(data,'Типы русел и дельт.json'));
  header.append(title,save);

  const layout=node('div','','type-layout');
  const rail=node('aside','','panel type-rail');
  const filters=node('div','','type-filters');
  filters.setAttribute('role','group');
  filters.setAttribute('aria-label','Обстановка осадконакопления');
  const filterButtons=new Map();
  for(const [key,label] of [['','Все обстановки'],...data.groups]) {
    const button=pressable(label,()=>{
      group=key;
      const visible=visibleTypes();
      paintIndex();
      if(visible.length&&!visible.includes(selected)) location.hash=typeRoute(visible[0].id);
    },!key);
    filterButtons.set(key,button);
    filters.append(button);
  }
  const search=node('input');
  search.type='search';
  search.placeholder='Тип, река, формация';
  search.setAttribute('aria-label','Поиск по типам и примерам');
  search.addEventListener('input',paintIndex);
  const count=node('output','','small');
  count.setAttribute('aria-live','polite');
  const list=node('ul','','type-list');
  list.setAttribute('aria-label','Каталог типов русел и дельт');
  const detail=node('article','','type-detail');
  rail.append(search,filters,count,list);
  layout.append(rail,detail);

  const reading=node('details','','panel type-references');
  const refs=node('ul');
  for(const reference of data.references) {
    const row=node('li');
    row.append(link(...reference));
    refs.append(row);
  }
  reading.append(node('summary','Как устроена типология и источники'),
    node('p','Форма русла, положение в осадочной системе и ведущий процесс — разные признаки. Они могут сочетаться. Например, отдельный рукав озёрной дельты может быть меандрирующим, а волновое влияние может усиливаться от одной её лопасти к другой.'),
    node('p','Указаны районы наблюдений в современных координатах. Планы схематичны и не в масштабе. Признаки и прогноз связности нужно проверять по данным конкретного объекта.'),refs);
  root.append(header,layout,reading);

  function visibleTypes() {
    const term=normalize(search.value);
    return data.types.filter(item=>(!group||item.group===group)&&normalize([
      item.name,item.term,item.modern.name,item.modern.place,item.ancient.name,item.ancient.place
    ].join(' ')).includes(term));
  }

  function paintIndex() {
    const visible=visibleTypes();
    const focused=document.activeElement?.classList.contains('type-choice')?document.activeElement.getAttribute('href'):null;
    for(const [key,button] of filterButtons) button.setAttribute('aria-pressed',String(key===group));
    count.textContent=visible.length+' из '+data.types.length;
    list.replaceChildren(...visible.map(item=>{
      const row=node('li');
      const entry=node('a','','type-choice');
      entry.href=typeRoute(item.id);
      entry.append(node('strong',item.name),node('small',names.get(item.group)));
      if(item===selected) entry.setAttribute('aria-current','true');
      entry.addEventListener('click',()=>{
        if(matchMedia('(max-width:780px)').matches) requestAnimationFrame(()=>detail.scrollIntoView({block:'start'}));
      });
      row.append(entry);
      return row;
    }));
    if(!visible.length) list.append(node('li','По запросу ничего не найдено.','small'));
    if(focused) [...list.querySelectorAll('a')].find(a=>a.getAttribute('href')===focused)?.focus({preventScroll:true});
  }

  function locationOf(example) {
    if(example.point) return example.point;
    const location=catalog.get(example.case)?.location;
    return location?[location.longitude,location.latitude]:null;
  }

  function paintWorld() {
    if(!map) return;
    const {width,height}=map.getBoundingClientRect();
    if(!width||!height) return;
    const ratio=Math.min(devicePixelRatio||1,2);
    map.width=Math.round(width*ratio);
    map.height=Math.round(height*ratio);
    const ctx=map.getContext('2d');
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.fillStyle='#203f43';
    ctx.fillRect(0,0,width,height);
    const scale=Math.min(width/360,height/154);
    const x=width/2,y=height/2+9*scale;
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    ctx.fillStyle='#5b7970';
    ctx.fill(land,'evenodd');
    ctx.restore();
    const current=locationOf(selected.modern),old=locationOf(selected.ancient);
    const together=current&&old&&Math.hypot(current[0]-old[0],current[1]-old[1])*scale<12;
    for(const [coords,color,offset] of [[current,'#9bdfd3',together?-5:0],[old,'#e8ba79',together?5:0]]) {
      if(!coords) continue;
      const px=x+coords[0]*scale+offset,py=y-coords[1]*scale;
      ctx.beginPath();
      ctx.arc(px,py,5,0,2*Math.PI);
      ctx.fillStyle=color;
      ctx.fill();
      ctx.lineWidth=2;
      ctx.strokeStyle='#1c4145';
      ctx.stroke();
    }
  }

  const observer=new ResizeObserver(()=>{
    if(drawing) drawTypePlan(drawing,selected);
    paintWorld();
  });

  function exampleCard(example, isModern) {
    const card=node('section','','panel type-example '+(isModern?'modern':'ancient'));
    card.append(node('p',isModern?'Современный пример':'Древний аналог','type-overline'),
      node('h4',example.name),node('p',example.place,'type-location'),node('p',example.text));
    const sources=node('div','','type-sources');
    sources.append(link(...example.source));
    if(example.also) sources.append(link(...example.also));
    card.append(sources);
    const links=node('div','','type-actions');
    const coords=locationOf(example);
    if(coords) {
      const [longitude,latitude]=coords;
      const a=link('Район на карте',`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=7/${latitude}/${longitude}`);
      a.className='chip';
      links.append(a);
    }
    if(example.case) {
      const a=node('a','Паспорт и 3D-модель','chip');
      a.href=recordHash(example.case,'volume');
      links.append(a);
    }
    if(links.childElementCount) card.append(links);
    return card;
  }

  function modeBar() {
    const bar=node('nav','','type-mode-bar');
    bar.setAttribute('aria-label','Виды выбранного типа');
    const modes=[['overview','План и примеры'],['models','3D и разрезы']];
    if(selected.id==='river-delta') modes.push(['evidence','Полевые данные']);
    for(const [view,name] of modes) {
      const tab=node('a',name,'chip');
      tab.href=typeRoute(selected.id,view);
      if(view===currentView) tab.setAttribute('aria-current','page');
      bar.append(tab);
    }
    return bar;
  }

  function render() {
    observer.disconnect();
    models?.destroy();
    models=null;
    drawing=null;
    map=null;
    if(currentView==='models'||currentView==='evidence') {
      const about=node('header','','type-model-heading');
      about.append(node('p',names.get(selected.group),'type-overline'),node('h3',selected.name));
      models=currentView==='evidence'?createDeltaEvidence(deltaObservations,deltaWellSeries,deltaMarineSeries,deltaAssets):createTypeModelPair(selected);
      detail.replaceChildren(modeBar(),about,models.panel);
      return;
    }
    const intro=node('section','','panel type-intro');
    const description=node('div','','type-intro-copy');
    description.append(node('p',names.get(selected.group),'type-overline'),node('h3',selected.name),
      node('p',selected.term,'type-term'),node('p',selected.form));
    const globe=node('figure','','type-globe');
    map=node('canvas');
    map.setAttribute('aria-hidden','true');
    const legend=node('figcaption');
    for(const [kind,label] of [['modern','Современный'],['ancient','Древний']]) {
      const item=node('span',label);
      item.className=kind;
      legend.append(item);
    }
    if(!locationOf(selected.ancient)) legend.lastChild.hidden=true;
    globe.append(map,legend);
    description.append(globe);

    const visual=node('figure','','type-visual');
    const surface=node('div','','type-visual-surface');
    drawing=node('canvas');
    drawing.setAttribute('role','img');
    drawing.setAttribute('aria-label',selected.form+' Схематический план.');
    const caption=node('figcaption','Схематический план · без масштаба');
    const choices=node('div','','type-visual-tools');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','Материалы для сравнения');
    const panes=new Map([['plan',{element:drawing,caption:'Схематический план · без масштаба'}]]);
    const modernAsset=typePhotos[selected.modern.photo];
    const reference=publishedFigures[selected.ancient.case]?.[selected.ancient.figure];
    if(modernAsset) {
      const img=node('img');
      img.src=modernAsset;
      img.alt=selected.modern.name+' на снимке NASA Earth Observatory';
      panes.set('modern',{element:img,caption:'NASA Earth Observatory · исходная публикация',url:selected.modern.photoUrl??selected.modern.source[1]});
    }
    if(reference) {
      const img=node('img');
      img.src=reference.asset;
      img.alt=reference.alt;
      panes.set('ancient',{element:img,caption:reference.caption,url:reference.url});
    }
    const buttons=new Map();
    function setVisual(key) {
      const pane=panes.get(key);
      for(const [name,element] of buttons) element.setAttribute('aria-pressed',String(key===name));
      for(const [name,entry] of panes) entry.element.hidden=name!==key;
      caption.replaceChildren(pane.url?link(pane.caption,pane.url):document.createTextNode(pane.caption));
      if(key==='plan') drawTypePlan(drawing,selected);
    }
    for(const [key,pane] of panes) {
      surface.append(pane.element);
      if(panes.size>1) {
        const button=pressable({plan:'Схема',modern:'Снимок NASA',ancient:'Рисунок статьи'}[key],()=>setVisual(key),key==='plan');
        buttons.set(key,button);
        choices.append(button);
      }
    }
    visual.append(surface,caption);
    if(choices.childElementCount) visual.prepend(choices);
    intro.append(description,visual);
    const examples=node('div','','type-examples');
    examples.append(exampleCard(selected.modern,true),exampleCard(selected.ancient,false));
    const guide=node('div','','panel type-guide');
    for(const [label,content] of [['Как распознать в разрезе',selected.recognize],['Что проверять в модели коллектора',selected.reservoir]]) {
      const part=node('section');
      part.append(node('h4',label),node('p',content));
      guide.append(part);
    }
    detail.replaceChildren(modeBar(),intro,examples,guide);
    setVisual(modernAsset?'modern':'plan');
    paintWorld();
    observer.observe(drawing);
    observer.observe(map);
  }

  return {show(id,view) {
    const next=index.get(id)??data.types[0];
    const nextView=view==='evidence'&&next.id==='river-delta'?'evidence':view==='models'?'models':'overview';
    if(group&&group!==next.group) group='';
    if(next!==selected||nextView!==currentView) {
      selected=next;
      currentView=nextView;
      root.dataset.view=currentView;
      render();
    }
    paintIndex();
  }};
}
