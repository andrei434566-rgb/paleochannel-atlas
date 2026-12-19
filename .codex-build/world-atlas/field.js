const fieldCanvas=$('#field-canvas');
let fieldCtx=fieldCanvas.getContext('2d');
const fieldChart=$('#field-canvas-frame');
const fDistance=$('#field-distance');
const fAngle=$('#field-angle');
const fLength=$('#field-length');
const fSite=$('#field-site');
const fWell=$('#field-well');
const fieldPalette={axis:'#c0d9ce',grid:'#a5c4b540',primary:'#eaf3eb',surface:'#10322d',deep:'#0c2926'};
const fieldSites=[
  ['channel','Магура · палеорусло'],
  ['pond','Магура · пруд'],
  ['ramdia','Рамдия · отмель']
];
const fieldSetting={
  'Seismite pond':'Пруд со следами разжижения осадков',
  'Paleochannel point bar':'Отмель на внутренней стороне излучины',
  'Paleochannel':'Заполнение палеорусла',
  'Paleochannel outer bank':'Внешний берег палеорусла',
  'Paleochannel thalweg':'Тальвег палеорусла',
  'Paleochannel bar, in farmfield (Gorai)':'Отмель палеорусла на сельхозугодьях'
};
const fieldKind={
  'Borehole, hand-drilled':'Скважина ручного бурения',
  'Exposure + borehole, hand drilled':'Обнажение и скважина ручного бурения',
  'Tube-well core':'Керн трубчатой скважины'
};
const fieldSampleTypes={
  'paleochannel bar sand':'Песок отмели',
  'agricultural sandy soil, likely bioturbated':'Песчаная почва со следами перемешивания',
  'sand below pond':'Песок под прудом',
  'mud below pond':'Тонкозернистые осадки под прудом',
  'intruded pond-wall mud':'Тонкозернистые осадки стенки пруда',
  'intruded pond-wall muddy soil':'Глинистая почва стенки пруда',
  'seismite sand dike':'Песчаная дайка',
  'paleochannel pointbar sand':'Песок отмели в излучине',
  'paleochannel fill sand':'Песчаное заполнение русла',
  'paleochannel fill mud':'Тонкозернистое заполнение русла'
};
const fieldViews={
  profiles:{title:'Поперечные профили',alt:'Оцифрованные профили трёх русел на общей шкале',note:'Нажмите на график или передвиньте ползунок. Глубина отсчитывается от верхней линии рисунка 2c. Вертикаль увеличена.'},
  wells:{title:'Точки бурения и отбора проб',alt:'Карта координат опубликованных точек',note:'Координаты переведены в локальную сетку метров. Если точки на карте совпадают, их можно выбрать из списка.'},
  volume:{title:'Экструзия опубликованного профиля',alt:'Профиль выбранного русла, повторённый вдоль условной оси',note:'Один поперечный профиль повторяется вдоль условной прямой. Длина задаётся ползунком. Вертикаль увеличена.'}
};
const fieldState={view:'profiles',profile:gangesField.profiles[0],distance:1460,
  site:'channel',wellId:'601893.017',angle:27,length:650,drag:null,frame:0,wellTargets:[]};
const fieldFont='"Segoe UI",system-ui,sans-serif';
const fieldBounds={distance:1900,depth:25};

function fieldText(value,x,y,options={}) {
  const {align='left',size=12,color=fieldPalette.axis,weight=500}=options;
  fieldCtx.font=weight+' '+size+'px '+fieldFont;
  fieldCtx.textAlign=align;
  fieldCtx.fillStyle=color;
  fieldCtx.fillText(value,x,y);
}
function fieldLine(points,color,width=1,dash=[]) {
  if(!points.length) return;
  fieldCtx.beginPath();
  fieldCtx.moveTo(points[0][0],points[0][1]);
  points.slice(1).forEach(([x,y])=>fieldCtx.lineTo(x,y));
  fieldCtx.strokeStyle=color;
  fieldCtx.lineWidth=width;
  fieldCtx.setLineDash(dash);
  fieldCtx.stroke();
  fieldCtx.setLineDash([]);
}
function fieldPolygon(points,color) {
  fieldCtx.beginPath();
  fieldCtx.moveTo(...points[0].slice(0,2));
  points.slice(1).forEach(point=>fieldCtx.lineTo(...point.slice(0,2)));
  fieldCtx.closePath();
  fieldCtx.fillStyle=color;
  fieldCtx.fill();
}
function fieldDot(x,y,radius,fill,ring) {
  fieldCtx.beginPath();
  fieldCtx.arc(x,y,radius,0,Math.PI*2);
  fieldCtx.fillStyle=fill;
  fieldCtx.fill();
  if(ring) {
    fieldCtx.strokeStyle=ring;
    fieldCtx.lineWidth=1.5;
    fieldCtx.stroke();
  }
}
function queueField() {
  if(!fieldState.frame) fieldState.frame=requestAnimationFrame(()=>{
    fieldState.frame=0;
    paintField();
  });
}
function paintField() {
  const {clientWidth:w,clientHeight:h}=fieldCanvas;
  if(!w||!h||!fieldCtx) return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  if(fieldCanvas.width!==Math.round(w*dpr)||fieldCanvas.height!==Math.round(h*dpr)) {
    fieldCanvas.width=Math.round(w*dpr);
    fieldCanvas.height=Math.round(h*dpr);
  }
  fieldCtx.setTransform(dpr,0,0,dpr,0,0);
  drawField(w,h,true);
}
function drawField(w,h,trackWells=false) {
  const backdrop=fieldCtx.createLinearGradient(0,0,0,h);
  backdrop.addColorStop(0,'#193f37');
  backdrop.addColorStop(1,fieldPalette.deep);
  fieldCtx.fillStyle=backdrop;
  fieldCtx.fillRect(0,0,w,h);
  if(fieldState.view==='profiles') paintProfiles(w,h);
  if(fieldState.view==='wells') paintWells(w,h,trackWells);
  if(fieldState.view==='volume') paintExtrusion(w,h);
}
function profileDepth(points,x) {
  if(x<points[0][0]||x>points.at(-1)[0]) return null;
  const right=points.findIndex(point=>point[0]>=x);
  if(right===0) return points[0][1];
  const [lo,z0]=points[right-1];
  const [hi,z1]=points[right];
  return mix(z0,z1,(x-lo)/(hi-lo));
}
function profileBox(w,h) {
  return {left:39,right:w-17,top:29,bottom:h-36};
}
function paintProfiles(w,h) {
  const box=profileBox(w,h);
  const x=distance=>mix(box.left,box.right,distance/fieldBounds.distance);
  const y=depth=>mix(box.top,box.bottom,depth/fieldBounds.depth);
  for(let value=0;value<=25;value+=5) {
    const yy=y(value);
    fieldLine([[box.left,yy],[box.right,yy]],value===0?'#cfe4db88':fieldPalette.grid);
    fieldText(String(value),box.left-8,yy+4,{align:'right',size:11});
  }
  const spacing=w<520?500:250;
  for(let value=0;value<1900;value+=spacing) {
    const xx=x(value);
    fieldLine([[xx,box.top],[xx,box.bottom]],fieldPalette.grid);
    fieldText(formatNumber(value),xx,box.bottom+16,{align:'center',size:11});
  }
  fieldText('Глубина, м',box.left,17,{size:11});
  fieldText('Расстояние, м',box.right,box.bottom+29,{align:'right',size:11});
  const active=fieldState.profile;
  if($('#field-overlay').checked) {
    for(const profile of gangesField.profiles) {
      if(profile.id===active.id) continue;
      fieldLine(profile.points.map(([a,b])=>[x(a),y(b)]),profile.color+'a8',1.55,[5,4]);
    }
  }
  const sections=active.points.map(([a,b])=>[x(a),y(b)]);
  fieldPolygon([[sections[0][0],box.top],...sections,[sections.at(-1)[0],box.top]],active.color+'35');
  fieldLine(sections,active.color,2.6);
  const xx=x(fieldState.distance);
  fieldLine([[xx,box.top],[xx,box.bottom]],'#e9efdbb5',1.1,[3,4]);
  const depth=profileDepth(active.points,fieldState.distance);
  if(depth!==null) fieldDot(xx,y(depth),4.7,active.color,'#fff9e4');
}

function paintWells(w,h,trackWells) {
  const holes=gangesField.boreholes.filter(hole=>hole.site===fieldState.site);
  const base=holes[0];
  const metresPerDegree=111319.5;
  const longitudeFactor=Math.cos(base.latitude*Math.PI/180)*metresPerDegree;
  const locations=holes.map(hole=>({hole,east:(hole.longitude-base.longitude)*longitudeFactor,
      north:(hole.latitude-base.latitude)*metresPerDegree}));
  const limits=axis=>[Math.min(...locations.map(entry=>entry[axis])),Math.max(...locations.map(entry=>entry[axis]))];
  const [eastLow,eastHigh]=limits('east'),[northLow,northHigh]=limits('north');
  const scale=Math.min((w-76)/Math.max(110,eastHigh-eastLow),(h-85)/Math.max(110,northHigh-northLow));
  const centerEast=(eastLow+eastHigh)/2,centerNorth=(northLow+northHigh)/2;
  const x=east=>w/2+(east-centerEast)*scale;
  const y=north=>h/2-(north-centerNorth)*scale;
  const bar=Math.min(w,h)*.27/scale;
  const barMetres=[5,10,20,50,100,250,500,1000].findLast(value=>value<=bar)??5;
  const step=barMetres*scale;
  for(let xx=(x(0)%step+step)%step;xx<w;xx+=step) fieldLine([[xx,0],[xx,h]],fieldPalette.grid);
  for(let yy=(y(0)%step+step)%step;yy<h;yy+=step) fieldLine([[0,yy],[w,yy]],fieldPalette.grid);
  fieldText('↑ Север',14,24,{weight:700});
  fieldLine([[16,h-23],[16+step,h-23]],'#ebf5ed',2.5);
  fieldText(formatNumber(barMetres)+' м',16,h-32,{size:11});
  const targets=locations.map(item=>({hole:item.hole,x:x(item.east),y:y(item.north)}));
  if(trackWells) fieldState.wellTargets=targets;
  for(const target of targets) {
    if(target.hole.id===fieldState.wellId) continue;
    fieldDot(target.x,target.y,4,target.hole.kind==='Tube-well core'?'#ebae6f':'#91c5b4','#142f2a');
  }
  const active=targets.find(item=>item.hole.id===fieldState.wellId);
  if(active) {
    fieldDot(active.x,active.y,8,'#f3d187','#fff9e3');
    const onRight=active.x<w-99;
    fieldText(active.hole.id,active.x+(onRight?12:-12),Math.max(24,active.y-10),{
      align:onRight?'left':'right',color:'#fff5d7',weight:750
    });
  }
}

function paintExtrusion(w,h) {
  const profile=fieldState.profile;
  const theta=fieldState.angle*Math.PI/180;
  const sin=Math.sin(theta),cos=Math.cos(theta);
  const extent=fieldState.length/2;
  const meanX=(profile.points[0][0]+profile.points.at(-1)[0])/2;
  const surface=profile.points.map(([x,depth])=>[x-meanX,depth]);
  const unscaled=(x,y,depth)=>{
    const row=x*sin+y*cos;
    return [x*cos-y*sin,row*.37+depth*21,row-depth*.2];
  };
  const candidate=surface.flatMap(([x,depth])=>[-extent,extent].map(y=>unscaled(x,y,depth)));
  const axis=index=>[Math.min(...candidate.map(point=>point[index])),Math.max(...candidate.map(point=>point[index]))];
  const [minX,maxX]=axis(0),[minY,maxY]=axis(1);
  const scale=Math.min((w-52)/(maxX-minX),(h-83)/(maxY-minY));
  const project=(x,y,z)=>{
    const [a,b,depth]=unscaled(x,y,z);
    return [w/2+(a-(minX+maxX)/2)*scale,h*.48+(b-(minY+maxY)/2)*scale,depth];
  };
  for(let k=-2000;k<=2000;k+=200) {
    const a=project(k,-1800,26),b=project(k,1800,26);
    const c=project(-1900,k,26),d=project(1900,k,26);
    fieldLine([a.slice(0,2),b.slice(0,2)],'#9eccb218');
    fieldLine([c.slice(0,2),d.slice(0,2)],'#9eccb218');
  }
  const nearY=cos>=0?extent:-extent;
  const farY=-nearY;
  const side=offset=>surface.map(([x,z])=>project(x,offset,z));
  const near=side(nearY),far=side(farY);
  const left=surface[0][0],right=surface.at(-1)[0];
  fieldPolygon([project(left,farY,0),...far,project(right,farY,0)],profile.color+'40');
  const strip=[];
  for(let i=1;i<surface.length;i++){
    const points=[far[i-1],far[i],near[i],near[i-1]];
    strip.push({points,d:points.reduce((sum,p)=>sum+p[2],0)/points.length});
  }
  strip.sort((a,b)=>a.d-b.d);
  for(const {points} of strip) fieldPolygon(points,profile.color+'72');
  fieldPolygon([project(left,farY,0),project(right,farY,0),project(right,nearY,0),project(left,nearY,0)],profile.color+'30');
  fieldPolygon([project(left,nearY,0),...near,project(right,nearY,0)],profile.color+'be');
  fieldLine(near.map(point=>point.slice(0,2)),'#fff7d5',2);
  fieldLine([project(left,nearY,0).slice(0,2),project(right,nearY,0).slice(0,2)],'#fff7d5b8',1.1,[4,4]);
  fieldText(profile.label,14,23,{weight:750,color:fieldPalette.primary});
  fieldText('Условная длина: '+formatNumber(fieldState.length)+' м',14,h-15,{size:11});
}

function updateFieldProfileReading() {
  fDistance.value=String(fieldState.distance);
  const depth=profileDepth(fieldState.profile.points,fieldState.distance);
  const depthText=depth===null?'за пределами линии':'глубина ≈ '+formatNumber(Math.round(depth*10)/10)+' м';
  $('#field-profile-reading').textContent=formatNumber(fieldState.distance)+' м · '+depthText;
  queueField();
}
function chooseFieldProfile(profile) {
  fieldState.profile=profile;
  $('#field-profile-buttons').querySelectorAll('button').forEach((b,i)=>
    b.setAttribute('aria-pressed',String(gangesField.profiles[i].id===profile.id)));
  if(profileDepth(profile.points,fieldState.distance)===null) {
    fieldState.distance=Math.round((profile.points[0][0]+profile.points.at(-1)[0])/20)*10;
  }
  updateFieldProfileReading();
}
const decimal=value=>String(value).replaceAll('.',',');
function readElevation(raw) {
  const match=String(raw??'').match(/^([\d.]+)(.*)$/);
  if(!match) return 'Нет значения';
  const labels={a:'Google Earth',b:'коррекция по модели рельефа',c:'теодолит'};
  const methods=match[2].split(',').filter(ch=>labels[ch]).map(ch=>labels[ch]).join(', ');
  return decimal(match[1])+' м'+(methods?' · '+methods:'');
}
function renderSelectedWell() {
  const hole=gangesField.boreholes.find(item=>item.id===fieldState.wellId);
  const detail=$('#field-well-detail');
  const values=node('dl');
  for(const [label,value] of [
    ['Глубина точки',decimal(hole.depthM)+' м'],['Высота поверхности',readElevation(hole.elevationText)],
    ['Широта',decimal(hole.latitude)+'°'],['Долгота',decimal(hole.longitude)+'°']
  ]) {
    const row=node('div');row.append(node('dt',label),node('dd',value));values.append(row);
  }
  const samples=node('ul','','field-samples');
  for(const sample of hole.samples) {
    const line=node('li');
    const age=sample.ageKa===null?'результат датирования отсутствует':decimal(sample.ageKa)+' ± '+decimal(sample.sigmaKa)+' тыс. лет';
    line.append(node('strong',sample.code+' · '+age));
    const context=(fieldSampleTypes[sample.description]??sample.description)+' · глубина '+decimal(sample.depthBelowSurfaceM)+' м';
    const annotation=sample.nearBorehole?' · отобрана рядом с точкой':'';
    line.append(node('p',context+annotation,'model-note'));
    if(sample.code==='RD III-2') line.append(node('p','Авторы считают возраст почвенной пробы ненадёжным.','model-note'));
    samples.append(line);
  }
  detail.replaceChildren(node('p',(fieldSetting[hole.setting]??hole.setting)+' · '+hole.id,'field-place'),
    node('p',fieldKind[hole.kind]??hole.kind,'model-note'),values,
    node('p',hole.samples.length?'Пробы и датировки OSL':'В приложении к статье для точки не указаны пробы OSL.','model-note'),
    samples);
  fWell.value=hole.id;
  queueField();
}
function chooseWellSite(key) {
  fieldState.site=key;
  fSite.value=key;
  const matches=gangesField.boreholes.filter(hole=>hole.site===key);
  fWell.replaceChildren();
  for(const hole of matches) addOption(fWell,hole.id,hole.id+' · '+decimal(hole.depthM)+' м');
  if(!matches.some(hole=>hole.id===fieldState.wellId)) fieldState.wellId=matches[0].id;
  renderSelectedWell();
}

const fieldButtons=[...document.querySelectorAll('[data-field-view]')];
function setFieldView(view) {
  fieldState.view=view;
  fieldChart.dataset.fieldMode=view;
  const config=fieldViews[view];
  fieldCanvas.setAttribute('aria-label',config.alt);
  $('#field-view-title').textContent=config.title;
  $('#field-view-note').textContent=config.note;
  for(const b of fieldButtons) b.setAttribute('aria-pressed',String(b.dataset.fieldView===view));
  const wells=view==='wells',profiles=view==='profiles';
  $('#field-overlay-label').hidden=!profiles;
  $('#field-site-label').hidden=!wells;
  $('#field-profile-controls').hidden=!profiles;
  $('#field-well-controls').hidden=!wells;
  $('#field-volume-controls').hidden=view!=='volume';
  $('#field-profile-aside').hidden=wells;
  $('#field-well-aside').hidden=!wells;
  queueField();
}
for(const b of fieldButtons) b.addEventListener('click',()=>setFieldView(b.dataset.fieldView));

for(const profile of gangesField.profiles) {
  const b=pressable('',()=>chooseFieldProfile(profile),profile===fieldState.profile);
  b.className='field-profile-choice';
  const portrait=node('span');
  const dot=node('i');
  dot.setAttribute('aria-hidden','true');
  dot.style.setProperty('--color',profile.color);
  portrait.append(dot,node('strong',profile.label));
  b.append(portrait,node('b','≈ '+formatNumber(profile.publishedAreaM2)+' м²'));
  $('#field-profile-buttons').append(b);
}
for(const [key,label] of fieldSites) addOption(fSite,key,label);
chooseWellSite(fieldState.site);
fSite.addEventListener('change',()=>chooseWellSite(fSite.value));
fWell.addEventListener('change',()=>{
  fieldState.wellId=fWell.value;
  renderSelectedWell();
});
fDistance.addEventListener('input',()=>{
  fieldState.distance=Number(fDistance.value);
  updateFieldProfileReading();
});
$('#field-overlay').addEventListener('change',queueField);
function setFieldAngle(value) {
  const rounded=Math.round(value);
  fieldState.angle=rounded>=-180&&rounded<=180?rounded:((rounded+540)%360)-180;
  fAngle.value=String(fieldState.angle);
  queueField();
}
fAngle.addEventListener('input',()=>setFieldAngle(Number(fAngle.value)));
fLength.addEventListener('input',()=>{
  fieldState.length=Number(fLength.value);
  $('#field-length-value').textContent=fLength.value+' м';
  queueField();
});
$('#field-reset').addEventListener('click',()=>{
  fLength.value='650';
  fLength.dispatchEvent(new Event('input'));
  setFieldAngle(27);
});
fieldCanvas.addEventListener('click',event=>{
  const rect=fieldCanvas.getBoundingClientRect();
  const x=event.clientX-rect.left,y=event.clientY-rect.top;
  if(fieldState.view==='profiles') {
    const box=profileBox(rect.width,rect.height);
    const distance=fieldBounds.distance*(x-box.left)/(box.right-box.left);
    fieldState.distance=clip(Math.round(distance/10)*10,0,Number(fDistance.max));
    updateFieldProfileReading();
  }
  if(fieldState.view==='wells') {
    const selected=fieldState.wellTargets.map(target=>({...target,distance:Math.hypot(target.x-x,target.y-y)}))
      .sort((a,b)=>a.distance-b.distance)[0];
    if(selected&&selected.distance<=19) {
      fieldState.wellId=selected.hole.id;
      renderSelectedWell();
    }
  }
});
fieldCanvas.addEventListener('pointerdown',event=>{
  if(fieldState.view!=='volume'||!event.isPrimary||event.button!==0) return;
  fieldCanvas.setPointerCapture(event.pointerId);
  fieldState.drag={id:event.pointerId,x:event.clientX,angle:fieldState.angle};
});
fieldCanvas.addEventListener('pointermove',event=>{
  const drag=fieldState.drag;
  if(drag?.id===event.pointerId) setFieldAngle(drag.angle+(event.clientX-drag.x)*.65);
});
fieldCanvas.addEventListener('lostpointercapture',()=>{fieldState.drag=null;});
new ResizeObserver(queueField).observe(fieldCanvas);

$('#field-article').href=gangesField.article;
$('#field-supplement').href=gangesField.supplement;
$('#field-figure-link').href=gangesField.figure;
$('#field-method').textContent=gangesField.profileMethod;
const fieldFigure=publishedFigures.ganges[1];
$('#field-figure').src=fieldFigure.asset;
$('#field-source-image').addEventListener('click',()=>enlargeFigure(fieldFigure));

$('#field-download').addEventListener('click',()=>downloadJSON(gangesField,'Ганг — профили и скважины.json'));
$('#field-png').addEventListener('click',()=>{
  const {view,profile,site,wellId,length}=fieldState;
  const legend=view==='profiles'?($('#field-overlay').checked?gangesField.profiles:[profile]):[];
  const label=fieldViews[view].title;
  let description=profile.label+' · '+$('#field-profile-reading').textContent;
  let note='Контуры вручную оцифрованы по рисунку 2c. Начало шкалы глубин — верхняя линия рисунка.';
  if(view==='wells') {
    description=fieldSites.find(([id])=>id===site)[1]+' · '+wellId;
    note='Координаты из приложения к статье. Точки показаны в локальной сетке метров.';
  }
  if(view==='volume') {
    description=profile.label+' · Условная длина '+formatNumber(length)+' м';
    note='Оцифрованный профиль повторяется вдоль прямой. Длина условная, вертикаль увеличена.';
  }
  downloadSnapshot({
    title:'Ганг под поверхностью',
    subtitle:label+' · '+description,
    notes:[note,gangesField.sourceLabel+' · '+gangesField.article],
    legend,
    filename:'Ганг — '+label+'.png',
    draw(context,width,height) {
      const screen=fieldCtx;
      fieldCtx=context;
      try {
        drawField(width,height);
      } finally {
        fieldCtx=screen;
      }
    }
  });
});
updateFieldProfileReading();
setFieldView('profiles');
