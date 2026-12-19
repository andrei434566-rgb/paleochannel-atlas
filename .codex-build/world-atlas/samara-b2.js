function createSamaraB2(root, data) {
  const {origin, sources, sites}=data;
  const located=sites.filter(site=>site.coordinates);
  const format=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1});
  const km=value=>format.format(value)+' км';
  const metres=value=>format.format(value)+' м';
  const range=(top,base)=>format.format(top)+'–'+metres(base);
  const kmPerLongitude=111.2*Math.cos(origin[1]*Math.PI/180);
  const types={control:'Подтверждённый Б₂',registry:'Кадастр · Б₂ не оценён',test:'Приток из Б₂',core:'Керн горизонта'};
  const source=id=>link(...sources[id]);
  const sourceLine=ids=>{
    const row=node('div','','b2-sources');
    row.append(...ids.map(source));
    return row;
  };
  const vector=([longitude,latitude])=>[(longitude-origin[0])*kmPerLongitude,(latitude-origin[1])*111.2];
  const distance=coords=>Math.round(Math.hypot(...vector(coords)));
  const route=id=>'#reservoir/samara'+(id==='zolnoe'?'':'/'+id);
  const buttonFor=(site, className)=>{
    const a=node('a','',className);
    a.href=route(site.id);
    a.dataset.site=site.id;
    a.setAttribute('aria-label',site.name+' · '+types[site.type]);
    return a;
  };
  let selected=sites[0];
  let well=selected.wells[0];

  const header=node('header','','b2-header');
  const heading=node('div');
  heading.append(node('p',data.horizon,'b2-kicker'),node('h3','Скважинные данные вокруг Новокуйбышевска'),
    node('p','Керн, каротаж и притоки из открытых источников. Нажмите на объект или выберите его из списка.'));
  const download=node('button','Скачать GeoJSON','button light');
  download.type='button';
  download.addEventListener('click',()=>{
    const features=sites.map(({coordinates,...site})=>({type:'Feature',id:site.id,
      geometry:coordinates?{type:'Point',coordinates}:null,
      properties:{...site,horizon:data.horizon,locationRole:coordinates?'Приблизительное положение месторождения по кадастру':'Устье не привязано'}}));
    downloadJSON({type:'FeatureCollection',name:'Скважинные данные по Б₂ · Самарская область',origin,sources,features},'Самарская область — скважинные данные Б2.geojson');
  });
  header.append(heading,download);

  const mapPanel=node('section','','panel b2-map-panel');
  mapPanel.append(node('h4','Жигулёвский вал и окрестности города'));
  const map=node('div','','b2-map');
  map.setAttribute('role','group');
  map.setAttribute('aria-label','Карта района Новокуйбышевска с точками кадастра');
  const canvas=node('canvas');
  canvas.setAttribute('aria-hidden','true');
  const markers=located.map(site=>{
    const marker=buttonFor(site,'b2-marker '+site.type);
    const label=node('span',site.label,'b2-marker-label');
    if(site.labelOffset[0]<0) label.classList.add('west');
    if(site.labelOffset[1]>0) label.classList.add('below');
    marker.append(node('span','','b2-marker-symbol'),label);
    marker.title=site.name+' · около '+km(distance(site.coordinates))+' от города';
    return marker;
  });
  map.append(canvas,...markers);
  const legend=node('div','','b2-legend');
  for(const [kind,label] of [['control',types.control],['registry',types.registry],['radius','20 км от города']]) {
    const item=node('span');
    item.append(node('i','','b2-legend-symbol '+kind),document.createTextNode(label));
    legend.append(item);
  }
  mapPanel.append(map,legend,node('p','Метки показывают приблизительные положения месторождений по кадастру. Расстояния до них округлены. Положение отдельных устьев по этим меткам неизвестно.','small'),source('basemap'));

  const reading=node('aside','','panel b2-reading');
  reading.append(node('h4','Где проверять Б₂'),node('p','Севернее и северо-западнее города: Зольненское и Яблоневый овраг — опорные участки с продуктивным Б₂. Между ними и в сторону города выдержанность песчаников требует скважинной корреляции.'),
    node('p','Для зоны в радиусе 20 км от города открытых скважинных данных недостаточно, чтобы провести контур коллектора. Восточнее и юго-восточнее кадастр даёт адреса поиска данных, а мощность, ФЕС и насыщение пока неизвестны.'),
    node('p','Начните с корреляции от тульского репера. Для оценки эффективной мощности откалибруйте ГИС по керну и проверьте, встречается ли в песчаниках битумная цементация. Насыщение уточняйте по испытаниям отдельных интервалов.'),
    sourceLine(['facies','zol-report','archive']));
  const siteList=node('div','','b2-site-list');
  siteList.setAttribute('aria-label','Объекты на карте и региональные скважины');
  for(const site of sites) {
    const item=buttonFor(site,'b2-site');
    const location=site.coordinates?'≈ '+km(distance(site.coordinates)):'без точки';
    item.append(node('span',site.name),node('small',types[site.type]+' · '+location));
    siteList.append(item);
  }
  reading.append(siteList);
  const layout=node('div','','b2-layout');
  layout.append(mapPanel,reading);
  const details=node('section','','panel b2-details');
  details.setAttribute('aria-label','Данные выбранного объекта');
  root.append(header,layout,details);

  function drawMap() {
    const {width,height}=map.getBoundingClientRect();
    if(!width||!height) return;
    const dpr=window.devicePixelRatio||1;
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    const context=canvas.getContext('2d');
    context.scale(dpr,dpr);
    const originX=width*.495, originY=height*.59;
    const scale=Math.min((width-36)/109,(height-42)/106);
    const project=coords=>{
      const [east,north]=vector(coords);
      return [originX+east*scale,originY-north*scale];
    };
    context.strokeStyle='#d8e3d9';
    context.lineWidth=1;
    const spacing=10*scale;
    for(let x=originX%spacing;x<width;x+=spacing) {
      context.beginPath(); context.moveTo(x,0); context.lineTo(x,height); context.stroke();
    }
    for(let y=originY%spacing;y<height;y+=spacing) {
      context.beginPath(); context.moveTo(0,y); context.lineTo(width,y); context.stroke();
    }
    context.strokeStyle='#69a9b7';
    context.lineWidth=width>480?3:2;
    context.lineCap='round';
    context.lineJoin='round';
    for(const line of samaraRivers) {
      context.beginPath();
      const [start,...rest]=line;
      context.moveTo(...project(start));
      for(const pair of rest) context.lineTo(...project(pair));
      context.stroke();
    }
    context.strokeStyle='#7e8c7f';
    context.lineWidth=1.5;
    context.setLineDash([4,5]);
    context.beginPath(); context.arc(originX,originY,20*scale,0,2*Math.PI); context.stroke();
    context.setLineDash([]);

    const label=(text,x,y,color='#35574d',align='left',bold=false)=>{
      context.font=(bold?'700 ':'')+'12px Segoe UI, sans-serif';
      context.textAlign=align;
      context.lineWidth=4;
      context.strokeStyle='#edf3ea';
      context.fillStyle=color;
      context.strokeText(text,x,y);
      context.fillText(text,x,y);
    };
    const place=(text,coords,dx,dy,primary=false)=>{
      const [x,y]=project(coords);
      context.fillStyle=primary?'#1b4034':'#638274';
      context.beginPath(); context.arc(x,y,primary?4:2.5,0,2*Math.PI); context.fill();
      label(text,x+dx,y+dy,'#254e42',dx<0?'right':'left',primary);
    };
    place('Новокуйбышевск',origin,7,16,true);
    place('Самара',[50.1002,53.1959],7,-9);
    place('Чапаевск',[49.7086,52.9817],-7,14);
    if(width>=540) {
      place('Жигулёвск',[49.4911,53.3997],-7,14);
      label('Волга',...project([49.73,53.16]),'#427a85','right');
    }
    label('С',width-24,22,'#35574d','center',true);
    context.fillStyle='#35574d';
    context.beginPath(); context.moveTo(width-24,29); context.lineTo(width-29,42); context.lineTo(width-19,42); context.fill();
    const x=18,y=height-17,length=20*scale;
    label('20 км',x+length/2,y-7,'#35574d','center');
    context.fillRect(x,y,length,2);
    context.fillRect(x,y-3,2,5);
    context.fillRect(x+length-2,y-3,2,5);
    located.forEach((site,index)=>{
      const [left,top]=project(site.coordinates);
      const marker=markers[index],label=marker.lastElementChild;
      Object.assign(marker.style,{left:left+'px',top:top+'px'});
      const start=left+site.labelOffset[0]-(site.labelOffset[0]<0?label.offsetWidth:0);
      label.style.left=(Math.min(width-label.offsetWidth-7,Math.max(7,start))-left+16)+'px';
      label.style.right='auto';
    });
  }
  new ResizeObserver(drawMap).observe(map);

  function renderWellPanel(site) {
    const logs=node('section','','b2-wells');
    logs.append(node('h4','Интервалы Б₂ по ГИС и керну'),node('p','Глубины переданы по публикации. Полосы отсчитаны от кровли Б₂ в каждой скважине. Оранжевым выделены описанные битуминозные прослои.','small'));
    const buttons=node('div','','b2-well-tabs');
    const display=node('div','','b2-well-display');
    const max=Math.max(...site.wells.map(row=>row.base-row.top));
    const plot=node('div','','b2-plot');
    for(const row of site.wells) {
      const button=node('button','№ '+row.id,'b2-well-choice');
      button.type='button';
      button.setAttribute('aria-pressed',String(row.id===well.id));
      button.addEventListener('click',()=>{
        well=row;
        for(const item of buttons.children) item.setAttribute('aria-pressed',String(item===button));
        paintWellTable();
      });
      buttons.append(button);
      const track=node('div','','b2-track');
      const body=node('div','','b2-track-body');
      body.style.width=((row.base-row.top)/max*100)+'%';
      for(const [top,base] of row.beds) {
        const bed=node('i');
        bed.style.left=((top-row.top)/(row.base-row.top)*100)+'%';
        bed.style.width=((base-top)/(row.base-row.top)*100)+'%';
        body.append(bed);
      }
      track.append(body);
      plot.append(node('div','№ '+row.id,'b2-track-label'),track,node('small',range(row.top,row.base)));
    }
    plot.setAttribute('aria-hidden','true');
    function paintWellTable() {
      display.replaceChildren(node('h5','Скважина № '+well.id+' · '+range(well.top,well.base)),node('p',well.description,'small'));
      const table=node('table','','b2-table');
      const head=node('thead'),header=node('tr');
      for(const title of ['Битуминозный прослой, м','Сопротивление, Ом·м']) header.append(node('th',title));
      head.append(header);
      const body=node('tbody');
      for(const [top,base,resistivity] of well.beds) {
        const row=node('tr');
        row.append(node('td',format.format(top)+'–'+format.format(base)),node('td',resistivity===null?'Нет значения':format.format(resistivity)));
        body.append(row);
      }
      table.append(head,body);
      display.append(table);
    }
    paintWellTable();
    display.setAttribute('aria-live','polite');
    logs.append(plot,buttons,display,sourceLine(['zol-logs','zol-100']));
    return logs;
  }

  function show(id) {
    selected=sites.find(site=>site.id===id)??sites[0];
    for(const item of root.querySelectorAll('[data-site]')) {
      if(item.dataset.site===selected.id) item.setAttribute('aria-current','true');
      else item.removeAttribute('aria-current');
    }
    const mapNote=selected.coordinates?'≈ '+km(distance(selected.coordinates))+' от города · точка месторождения':'Скважина без координат устья';
    details.replaceChildren(node('p',types[selected.type]+' · '+mapNote,'b2-kicker'),
      node('h4',selected.name),node('p',selected.summary));
    if(selected.locationSource) details.append(sourceLine([selected.locationSource]));
    if(selected.stats) {
      const stats=node('dl','','b2-stats');
      for(const [value,label] of selected.stats) {
        const item=node('div');
        item.append(node('dt',label),node('dd',value));
        stats.append(item);
      }
      details.append(stats);
    }
    if(selected.observations) {
      const evidence=node('div','','b2-observations');
      for(const observation of selected.observations) {
        const item=node('section');
        item.append(node('h5',observation.kind),node('p',observation.text),sourceLine(observation.sources));
        evidence.append(item);
      }
      details.append(evidence);
    }
    if(selected.wells) details.append(renderWellPanel(selected));
  }
  root.addEventListener('click',event=>{
    if(event.target.closest('[data-site]')&&details.getBoundingClientRect().top>innerHeight-120) {
      details.scrollIntoView({block:'start'});
    }
  });
  return {show};
}
