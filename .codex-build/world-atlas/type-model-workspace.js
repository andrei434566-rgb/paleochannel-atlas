function createTypeModelPair(item) {
  const definition=typeModelPairs[item.id];
  const state={cut:definition.slice,angle:32,orientation:definition.orientation??'cross',emphasis:true};
  const panel=node('div','','type-model-workspace');
  const toolbar=node('div','','panel type-model-tools');
  const controls=node('div','','type-model-controls');
  const orientation=node('div','','type-model-direction');
  orientation.setAttribute('role','group');
  orientation.setAttribute('aria-label','Направление разреза');
  const directionButtons=new Map();
  for(const [id,label] of [['cross','Поперечный'],['along','Продольный']]) {
    const button=pressable(label,()=>{
      state.orientation=id;
      for(const [key,control] of directionButtons) control.setAttribute('aria-pressed',String(key===id));
      schedule();
    },id===state.orientation);
    directionButtons.set(id,button);
    orientation.append(button);
  }
  const targets=pressable('Выделить песок и гравий',()=>{
    state.emphasis=!state.emphasis;
    targets.setAttribute('aria-pressed',String(state.emphasis));
    schedule();
  },state.emphasis);
  controls.append(orientation,targets);

  const sliders=node('div','','type-model-sliders');
  function rangeControl(key,label,min,max,unit) {
    const group=node('div');
    const caption=node('label',label);
    const slider=node('input');
    slider.id='type-model-'+key;
    slider.type='range';
    slider.min=min;
    slider.max=max;
    slider.value=state[key];
    caption.htmlFor=slider.id;
    const reading=node('output',state[key]+unit);
    reading.htmlFor=slider.id;
    slider.addEventListener('input',()=>{
      state[key]=Number(slider.value);
      reading.value=state[key]+unit;
      schedule();
    });
    group.append(caption,reading,slider);
    sliders.append(group);
    return slider;
  }
  rangeControl('cut','Положение разреза А–А′',10,97,'%');
  const rotation=rangeControl('angle','Поворот двух блоков',16,164,'°');

  const legend=node('ul','','type-model-legend');
  legend.setAttribute('aria-label','Фации на модели и разрезе');
  const used=new Set([...definition.modern,...definition.ancient].map(body=>body.material));
  for(const [key,facies] of Object.entries(typeFacies)) {
    if(key!=='host'&&!used.has(key)) continue;
    const row=node('li',facies.title);
    row.dataset.material=key;
    legend.append(row);
  }
  const note=node('p','Концептуальные модели по опубликованным материалам. Размеры условны. Подсветка показывает фации, в которых стоит проверить пористость и проницаемость.','small type-model-note');
  toolbar.append(controls,sliders,legend,note);

  const cards=node('div','','type-model-cards');
  const views=['modern','ancient'].map(key=>{
    const modern=key==='modern';
    const example=item[key];
    const card=node('section','','panel type-model-card '+key);
    const intro=node('header');
    intro.append(node('p',modern?'Современный пример':'Древний аналог','type-overline'),node('h4',example.name),
      node('p',example.place,'small'));
    const volume=node('canvas','','type-volume-preview');
    const cut=node('canvas','','type-section-preview');
    for(const [canvas,label] of [[volume,'3D-блок'],[cut,'Разрез А–А′']]) {
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',label+' · '+example.name);
    }
    const overline=node('h5','Что пересекает разрез');
    const readout=node('ul','','type-model-units');
    const ref=node('p','','type-model-source');
    ref.append(link(...example.source));
    if(example.also) ref.append(link(...example.also));
    card.append(intro,volume,cut,overline,readout,ref);
    cards.append(card);

    let drag=null;
    volume.addEventListener('pointerdown',event=>{
      if(!event.isPrimary||event.button!==0) return;
      drag={id:event.pointerId,start:event.clientX,angle:state.angle};
      volume.setPointerCapture(event.pointerId);
    });
    volume.addEventListener('pointermove',event=>{
      if(drag?.id!==event.pointerId) return;
      rotation.value=clip(Math.round(drag.angle+(event.clientX-drag.start)*.53),Number(rotation.min),Number(rotation.max));
      rotation.dispatchEvent(new Event('input'));
    });
    volume.addEventListener('lostpointercapture',()=>{drag=null;});
    return {volume,cut,readout,model:{bodies:definition[key],host:definition.host,terrain:definition.terrain,modern}};
  });
  const hint=node('section','','panel type-model-interpretation');
  hint.append(node('h4','Где искать коллектор'),node('p',definition.check),
    node('p','Верх древнего блока показывает проекцию погребённых тел. Связность, насыщение и качество коллектора проверяйте по данным участка.','small'));
  panel.append(toolbar,cards,hint);

  let frame=0;
  const observer=new ResizeObserver(schedule);
  for(const view of views) observer.observe(view.volume);
  schedule();

  function schedule() {
    if(!frame) frame=requestAnimationFrame(()=>{
      frame=0;
      paint();
    });
  }

  function paint() {
    if(!panel.clientWidth) return;
    const colorKey=state.orientation+'/'+state.emphasis;
    const sectionKey=colorKey+'/'+state.cut;
    for(const view of views) {
      if(view.colorKey!==colorKey) {
        view.colorKey=colorKey;
        view.plan=typePlanTexture(view.model,state.orientation,state.emphasis);
      }
      if(view.sectionKey!==sectionKey) {
        view.sectionKey=sectionKey;
        view.section=typeSectionTexture(view.model,position=>typeCoordinates(state.orientation,state.cut,position),state.emphasis);
        view.left=typeSectionTexture(view.model,position=>typeCoordinates(state.orientation,state.cut*position/100,0),state.emphasis);
        view.right=typeSectionTexture(view.model,position=>typeCoordinates(state.orientation,state.cut*position/100,100),state.emphasis);
        const order=[...view.section.visible].sort((a,b)=>Number(Boolean(typeFacies[b.material].target))-Number(Boolean(typeFacies[a.material].target)));
        view.readout.replaceChildren(...order.map(body=>{
          const row=node('li',body.name);
          row.dataset.material=body.material;
          row.title=typeFacies[body.material].title;
          return row;
        }));
        if(!order.length) view.readout.append(node('li','Вмещающая толща'));
      }
      paintTypeVolume(view.volume,view,state);
      paintTypeSection(view.cut,view.section,state.orientation);
    }
  }
  return {panel,destroy(){observer.disconnect();cancelAnimationFrame(frame);}};
}
