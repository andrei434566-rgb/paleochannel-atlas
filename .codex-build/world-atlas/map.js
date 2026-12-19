function createAtlasMap(eraColors,selectCase,openModel,saveButton) {
  const stage=$('#map-stage'),canvas=$('#map-land'),ctx=canvas.getContext('2d');
  const pinLayer=$('#map-pins'),preview=$('#map-preview'),cluster=$('#cluster');
  const region=$('#map-region'),status=$('#map-count'),scaleLabel=$('#map-scale');
  const zoomIn=$('#map-in'),zoomOut=$('#map-out'),reset=$('#map-reset');
  const world={x:0,y:-10,zoom:1};
  const camera={...world};
  const maximumZoom=64;
  const regions=[
    ['world','Весь мир'],
    ['na','Северная Америка',[-132,-49,19,62]],
    ['sa','Южная Америка',[-86,-33,-58,11]],
    ['eu','Европа',[-17,35,33,70]],
    ['af','Африка',[-24,55,-40,38]],
    ['as','Азия',[53,143,-2,70]],
    ['au','Австралия',[107,157,-48,-9]],
    ['custom','Свободный обзор']
  ];
  const labels=[
    ['СЕВЕРНАЯ АМЕРИКА',-106,56],['ЮЖНАЯ АМЕРИКА',-58,-17],['ЕВРОПА',16,43],
    ['АФРИКА',17,8],['АЗИЯ',104,58],['АВСТРАЛИЯ',134,-22],
    ['Тихий океан',-145,8],['Атлантический океан',-31,21],['Индийский океан',70,-26]
  ];
  const landPath=new Path2D();
  for(const polygon of atlasLand) {
    for(const ring of polygon) {
      landPath.moveTo(ring[0],ring[1]);
      for(let i=2;i<ring.length;i+=2) landPath.lineTo(ring[i],ring[i+1]);
      landPath.closePath();
    }
  }
  const pointOf=item=>[item.location.longitude,-item.location.latitude];
  const pointers=new Map();
  let entries=[],selected=null,openCluster=[],frame=0;
  let dragged=false,ignoreClickUntil=0;
  let pinButtons=new Map();

  function view() {
    const w=stage.clientWidth,h=stage.clientHeight;
    const k=Math.min(w/360,h/150)*camera.zoom;
    return {w,h,k,x:w/2-camera.x*k,y:h/2-camera.y*k};
  }
  function moveCamera(x,y,zoom) {
    camera.zoom=clip(zoom,1,maximumZoom);
    const {w,h,k}=view();
    const halfWidth=w/(2*k),halfHeight=h/(2*k);
    camera.x=halfWidth>=180?0:clip(x,-180+halfWidth,180-halfWidth);
    camera.y=halfHeight>=75?-10:clip(y,-85+halfHeight,65-halfHeight);
    schedule();
  }
  function switchRegion(key) {
    const bounds=regions.find(item=>item[0]===key)?.[2];
    if(key==='custom') return;
    if(bounds) {
      const [west,east,south,north]=bounds;
      const {w,h,k}=view();
      const base=k/camera.zoom;
      const zoom=Math.min(w/(east-west),h/(north-south))*.88/base;
      moveCamera((west+east)/2,-(south+north)/2,zoom);
    } else {
      moveCamera(world.x,world.y,world.zoom);
    }
    region.value=key;
  }
  function zoomAt(next,from,to=from) {
    if(next===1) {
      switchRegion('world');
      return;
    }
    const {w,h,k,x,y}=view();
    const zoom=clip(next,1,maximumZoom),newScale=k*zoom/camera.zoom;
    moveCamera((from.x-x)/k-(to.x-w/2)/newScale,
      (from.y-y)/k-(to.y-h/2)/newScale,zoom);
    region.value='custom';
  }
  function nudge(factor) {
    const {w,h}=view();
    zoomAt(Math.round(clip(camera.zoom*factor,1,maximumZoom)*100)/100,{x:w/2,y:h/2});
  }
  function locate(item) {
    const [x,y]=pointOf(item);
    moveCamera(x,y,Math.max(5,camera.zoom));
    region.value='custom';
  }
  for(const [key,label] of regions) addOption(region,key,label);
  region.querySelector('[value="custom"]').disabled=true;
  region.addEventListener('change',()=>switchRegion(region.value));
  zoomIn.addEventListener('click',()=>nudge(1.6));
  zoomOut.addEventListener('click',()=>nudge(1/1.6));
  reset.addEventListener('click',()=>switchRegion('world'));

  function paintLand({w,h,k,x,y}) {
    const dpi=Math.min(devicePixelRatio||1,2);
    const width=Math.round(w*dpi),height=Math.round(h*dpi);
    if(canvas.width!==width||canvas.height!==height) {
      canvas.width=width;
      canvas.height=height;
    }
    ctx.setTransform(dpi,0,0,dpi,0,0);
    const sea=ctx.createLinearGradient(0,0,0,h);
    sea.addColorStop(0,'#264e4a');
    sea.addColorStop(1,'#142f34');
    ctx.fillStyle=sea;
    ctx.fillRect(0,0,w,h);
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(k,k);
    ctx.fillStyle='#a9bd9d';
    ctx.fill(landPath,'nonzero');
    ctx.strokeStyle='#47776d';
    ctx.lineWidth=.68/k;
    ctx.lineJoin='round';
    ctx.stroke(landPath);
    ctx.restore();

    const step=[1,2,5,10,15,30,60,90].find(value=>value*k>=45)??90;
    ctx.beginPath();
    for(let lon=Math.max(-180,Math.ceil(-x/k/step)*step);lon<=180&&lon*k+x<=w;lon+=step) {
      const px=x+lon*k;
      ctx.moveTo(px,0);ctx.lineTo(px,h);
    }
    for(let lat=Math.ceil(Math.max(-90,-y/k)/step)*step;lat<=90&&lat*k+y<=h;lat+=step) {
      const py=y+lat*k;
      ctx.moveTo(0,py);ctx.lineTo(w,py);
    }
    ctx.strokeStyle='#e6f4e92c';
    ctx.lineWidth=1;
    ctx.stroke();

    if(camera.zoom<=1.6&&w>=510) {
      ctx.textAlign='center';
      for(const [name,lon,lat] of labels) {
        const ocean=name.includes('океан');
        ctx.font=ocean?'italic 11px Georgia':'650 9px "Segoe UI", sans-serif';
        ctx.fillStyle=ocean?'#c9e0d6ac':'#173b35d9';
        ctx.fillText(name,x+lon*k,y-lat*k);
      }
    }
  }

  function clustersInFrame(projection) {
    const {w,h,k,x,y}=projection;
    const groups=[],visible=new Set();
    for(const item of entries) {
      const [lon,lat]=pointOf(item);
      const px=x+lon*k,py=y+lat*k;
      if(px<0||px>w||py<0||py>h) continue;
      visible.add(item.id);
      const near=groups.find(group=>Math.hypot(group.x-px,group.y-py)<31);
      if(near) near.items.push(item);
      else groups.push({x:px,y:py,items:[item]});
    }
    return {groups,visible};
  }
  function makePin(items,key) {
    const b=node('button','','map-pin');
    const names=items.map(item=>item.name).join(', ');
    const single=items.length===1;
    b.type='button';
    b.dataset.mapKey=key;
    b.setAttribute('aria-label',(single?'На карте: ':'Объекты рядом: ')+names);
    b.title=names;
    b.classList.toggle('multiple',!single);
    b.append(node('span',single?'':String(items.length),'dot'));
    b.addEventListener('click',()=>{
      if(single) {
        openCluster=[];
        showCluster();
        choose(items[0]);
        return;
      }
      openCluster=items;
      showCluster(true);
    });
    return b;
  }
  const groupKey=items=>items.map(item=>item.id).join(',');
  function paintPins(groups,{w,h}) {
    const buttons=new Map();
    for(const group of groups) {
      const key=groupKey(group.items);
      const b=pinButtons.get(key)??makePin(group.items,key);
      const current=group.items.find(item=>item.id===selected?.id);
      b.classList.toggle('selected',Boolean(current));
      b.setAttribute('aria-pressed',String(Boolean(current)));
      b.style.setProperty('--era',eraColors[(current??group.items[0]).era]);
      b.style.left=clip(group.x,15,w-15)+'px';
      b.style.top=clip(group.y,15,h-15)+'px';
      buttons.set(key,b);
    }
    if([...pinButtons.keys()].join('|')!==[...buttons.keys()].join('|')) {
      const active=document.activeElement.dataset?.mapKey;
      pinLayer.replaceChildren(...buttons.values());
      if(active) (buttons.get(active)??stage).focus({preventScroll:true});
    }
    pinButtons=buttons;
  }
  function schedule() {
    if(!frame) frame=requestAnimationFrame(()=>{
      frame=0;
      const projection=view();
      if(!projection.w||!projection.h) return;
      paintLand(projection);
      const {groups,visible}=clustersInFrame(projection);
      paintPins(groups,projection);
      if(openCluster.length&&!pinButtons.has(groupKey(openCluster))) {
        const clusterHadFocus=cluster.contains(document.activeElement);
        openCluster=[];
        showCluster();
        if(clusterHadFocus) stage.focus({preventScroll:true});
      }
      const line='В кадре '+visible.size+' из '+entries.length;
      if(status.textContent!==line) status.textContent=line;
      const zoom=formatNumber(Math.round(camera.zoom*10)/10)+'×';
      if(scaleLabel.textContent!==zoom) scaleLabel.textContent=zoom;
      zoomOut.disabled=camera.zoom<=1;
      zoomIn.disabled=camera.zoom>=maximumZoom;
    });
  }
  function renderPreview() {
    if(!selected) {
      preview.replaceChildren(node('p','Нет объектов по выбранным фильтрам.','map-preview-empty'));
      return;
    }
    const era=node('p',selected.era,'map-era');
    era.style.setProperty('--era',eraColors[selected.era]);
    const title=node('h3',selected.name);
    const actions=node('div','','map-actions');
    const open=node('button','Открыть 3D и данные','button map-open');
    open.type='button';
    open.addEventListener('click',()=>openModel(selected.id));
    const center=node('button','К точке','button light');
    center.type='button';
    center.addEventListener('click',()=>locate(selected));
    actions.append(open,center,saveButton(selected));
    if(selected.survey) {
      const route=node('a','Трасса русла','button light');
      route.href=recordHash(selected.id,'trace');
      actions.append(route);
    }
    preview.replaceChildren(era,title,node('p',selected.region.split(' · ')[0],'map-locality'),
      node('p',selected.age.label,'map-age'),actions);
  }
  function choose(item) {
    if(item.id!==selected?.id) selectCase(item.id);
  }
  function showCluster(focus=false) {
    cluster.hidden=!openCluster.length;
    if(cluster.hidden) return;
    const label=node('p','Объекты рядом','map-cluster-title');
    const choices=openCluster.map(item=>{
      const button=pressable(item.name,()=>choose(item),item.id===selected?.id);
      button.dataset.mapCase=item.id;
      return button;
    });
    const active=document.activeElement.dataset?.mapCase;
    cluster.replaceChildren(label,...choices);
    const next=focus?choices[0]:choices.find(button=>button.dataset.mapCase===active);
    next?.focus({preventScroll:!focus});
  }

  const relative=(clientX,clientY)=>{
    const rect=stage.getBoundingClientRect();
    return {x:clientX-rect.left,y:clientY-rect.top};
  };
  stage.addEventListener('wheel',event=>{
    if(!event.ctrlKey&&!event.metaKey) return;
    event.preventDefault();
    zoomAt(camera.zoom*(event.deltaY<0?1.35:1/1.35),relative(event.clientX,event.clientY));
  },{passive:false});
  stage.addEventListener('keydown',event=>{
    if(event.target!==stage||event.altKey||event.ctrlKey||event.metaKey) return;
    const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if(directions[event.key]) {
      const [dx,dy]=directions[event.key],{k}=view();
      moveCamera(camera.x+dx*46/k,camera.y+dy*46/k,camera.zoom);
      if(camera.zoom>1) region.value='custom';
    } else if(event.key==='+'||event.key==='=') nudge(1.6);
    else if(event.key==='-'||event.key==='−') nudge(1/1.6);
    else if(event.key==='Home'||event.key==='0') switchRegion('world');
    else return;
    event.preventDefault();
  });
  stage.addEventListener('pointerdown',event=>{
    if(event.button!==0||pointers.size===2) return;
    if(!pointers.size) {
      dragged=false;
      ignoreClickUntil=0;
    }
    const point=relative(event.clientX,event.clientY);
    pointers.set(event.pointerId,point);
  });
  stage.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if(!previous) return;
    const current=relative(event.clientX,event.clientY);
    if(!dragged&&pointers.size===1&&Math.hypot(current.x-previous.x,current.y-previous.y)<5) return;
    dragged=true;
    for(const id of pointers.keys()) if(!stage.hasPointerCapture(id)) stage.setPointerCapture(id);
    pointers.set(event.pointerId,current);
    if(pointers.size===2) {
      const other=[...pointers.values()].find(point=>point!==current);
      const before=Math.hypot(previous.x-other.x,previous.y-other.y);
      const after=Math.hypot(current.x-other.x,current.y-other.y);
      const middle=point=>({x:(point.x+other.x)/2,y:(point.y+other.y)/2});
      if(before>2) zoomAt(camera.zoom*after/before,middle(previous),middle(current));
    } else {
      const {k}=view();
      moveCamera(camera.x+(previous.x-current.x)/k,camera.y+(previous.y-current.y)/k,camera.zoom);
      if(camera.zoom>1) region.value='custom';
    }
  });
  function release(event) {
    if(pointers.delete(event.pointerId)&&dragged) ignoreClickUntil=performance.now()+320;
  }
  stage.addEventListener('pointerup',release);
  stage.addEventListener('pointercancel',release);
  stage.addEventListener('pointerleave',event=>{
    if(event.pointerType==='mouse'&&!stage.hasPointerCapture(event.pointerId)) release(event);
  });
  stage.addEventListener('click',event=>{
    if(event.detail>0&&performance.now()<ignoreClickUntil) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  },true);
  new ResizeObserver(()=>{
    if(stage.clientWidth&&stage.clientHeight) moveCamera(camera.x,camera.y,camera.zoom);
  }).observe(stage);

  return {
    update(items,item) {
      const changed=selected!==item;
      entries=items;
      selected=item;
      if(changed||!preview.childNodes.length) renderPreview();
      openCluster=openCluster.filter(entry=>entries.includes(entry));
      showCluster();
      schedule();
    },
    locate,
    resetView:()=>switchRegion('world')
  };
}
