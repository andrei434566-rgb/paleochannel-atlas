function createDeltaEvidence(data, wellSeries, marineSeries, assets) {
  const panel=node('section','','delta-evidence');
  panel.setAttribute('aria-label','Полевые данные Миссисипи и Феррона');
  const header=node('div','','panel delta-evidence-summary');
  const findings=node('div');
  findings.append(node('h4','Где подтверждены свойства коллектора'),
    node('p','Феррон: в точке T9-72 совпали пористость по шлифу 8% и k 565,42 мД. В скважине IC-5A на 212,80 ft измерено 718,20 мД. Это локальные замеры. Связность между точками и насыщение углеводородами по этим данным не установлены.'),
    node('p','Миссисипи: в керне PS17-09 на ≈0,52 м виден тонкий песчаный прослой, для него k не опубликована. Пористые тонкозернистые осадки геотехнической скважины Boring 5 показывают низкую расчётную фильтрацию.'));
  const actions=node('div','','delta-evidence-actions');
  const exportButton=node('button','Скачать измерения','button light');
  exportButton.type='button';
  exportButton.addEventListener('click',()=>downloadJSON({observations:data,wellSeries,marineSeries,
    methods:{k:'Таблицы OFR-389, минипермеаметр, мД',gr:'Оцифровка векторной ГК с листов 14–16, API',
      gammaDensity:'Оцифровка рисунка 3 Duxbury и др., 2024, г/см³',hydraulicConductivity:'Johns и др., 1985, табл. 8, расчёт по консолидации, см/с'}},'Миссисипи — Феррон. Наблюдения.json'));
  actions.append(exportButton);
  header.append(findings,actions);
  panel.append(header);
  const cards=node('div','','delta-evidence-cards');
  panel.append(cards);

  const lithology={sand:'#e2b474',mixed:'#9aada1',mud:'#5d7581'};
  const markerColor={confirmed:'#ffc379',sand:'#f1d1a4',fine:'#8ad4cf'};
  const ft=.3048;
  const reading=(value,digits=2)=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:digits}).format(value);
  const axisReading=value=>value!==0&&value<.1?value.toExponential():reading(value);
  const scientific=value=>{
    const [mantissa,power]=value.toExponential(3).split('e');
    const superscript=String(Number(power)).replace(/[-0-9]/g,c=>c==='-'?'⁻':'⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]);
    return reading(Number(mantissa),3)+' × 10'+superscript;
  };
  const siteDepth=(site,value)=>site.unit==='ft'?value*ft:value;
  const sourceLinks=(parent,ids)=>{
    for(const key of ids) parent.append(link(...data.sources[key]));
  };

  function fields(site) {
    if(wellSeries[site.id]) {
      const {gr,k}=wellSeries[site.id];
      return [
        {label:'ГК, API ≈',values:gr,min:0,max:320,color:'#3e8e80',line:true},
        {label:'k, мД · log',values:k,min:.1,max:1000,color:'#a15c1b',log:true}
      ];
    }
    if(marineSeries[site.id]) return [{label:'Гамма-плотность, г/см³ ≈',values:marineSeries[site.id],min:1,max:2,color:'#3e8e80',line:true}];
    const isOutcrop=site.status==='outcrop';
    return [
      {label:isOutcrop?'φ по шлифу, %':'Начальная φ, %',values:site.plugs.map(([,depth,value])=>[depth,value]),min:isOutcrop?0:50,max:isOutcrop?15:80,color:'#3e8e80'},
      {label:isOutcrop?'k, мД · log':'K, см/с · log',values:site.plugs.map(([,depth,,value])=>[depth,value]),min:isOutcrop?1:1e-9,max:isOutcrop?1000:1e-6,color:'#a15c1b',log:true}
    ];
  }

  function paintDepth(canvas,site,tracks,cursor) {
    const screen=typeDrawingContext(canvas);
    if(!screen) return;
    const {ctx,width,height}=screen;
    const top=34,bottom=height-23,left=45,limit=width-12;
    const [min,max]=site.range;
    const y=value=>top+(site.up?(max-value):(value-min))/(max-min)*(bottom-top);
    ctx.fillStyle='#f0f4ed';
    ctx.fillRect(0,0,width,height);
    ctx.font='11px Segoe UI, system-ui';
    ctx.fillStyle='#3f5f55';
    ctx.fillText(site.unit==='ft'?'ft':'м',8,18);
    ctx.fillText(site.up?'↑':'↓',24,18);
    ctx.textAlign='left';
    for(let i=0;i<=5;i++) {
      const depth=mix(min,max,i/5),row=y(depth);
      ctx.fillStyle='#d9e5dc';
      ctx.fillRect(left,row,limit-left,1);
      ctx.fillStyle='#3f5f55';
      ctx.fillText(reading(depth,1),7,row+4);
    }
    const logsStart=site.zones?left+24:left;
    for(const [from,to,key] of site.zones??[]) {
      ctx.fillStyle=lithology[key];
      ctx.fillRect(left,y(from),18,y(to)-y(from));
    }
    const trackWidth=(limit-logsStart)/tracks.length;
    for(const [i,track] of tracks.entries()) {
      const x0=logsStart+trackWidth*i+4,x1=logsStart+trackWidth*(i+1)-5;
      const x=value=>{
        const transform=track.log?Math.log10:number=>number;
        return mix(x0,x1,clip((transform(value)-transform(track.min))/(transform(track.max)-transform(track.min)),0,1));
      };
      ctx.font='650 11px Segoe UI, system-ui';
      ctx.fillStyle='#284b41';
      ctx.fillText(track.label.replace(' · log',' · лог. шкала'),x0,17,x1-x0);
      ctx.font='10px Segoe UI, system-ui';
      ctx.fillText(axisReading(track.min),x0,height-7);
      ctx.textAlign='right';
      ctx.fillText(axisReading(track.max),x1,height-7);
      ctx.textAlign='left';
      ctx.strokeStyle='#cbd8ce';
      ctx.strokeRect(x0+.5,top+.5,x1-x0,bottom-top);
      ctx.beginPath();
      let started=false;
      for(const [depth,value] of track.values) {
        if(depth<min||depth>max||value===null||(track.log&&value<=0)) {
          started=false;
          continue;
        }
        if(track.line) ctx[started?'lineTo':'moveTo'](x(value),y(depth));
        else {
          ctx.moveTo(x(value)+1.45,y(depth));
          ctx.arc(x(value),y(depth),1.45,0,Math.PI*2);
        }
        started=true;
      }
      if(track.line) {
        ctx.strokeStyle=track.color;
        ctx.stroke();
      } else {
        ctx.fillStyle=track.color;
        ctx.fill();
      }
    }
    for(const [depth,,kind] of site.markers??[]) {
      ctx.fillStyle=kind==='confirmed'?'#a15c1b':'#ba8c55';
      ctx.fillRect(left-4,y(depth)-2,site.zones?21:10,4);
    }
    ctx.beginPath();
    ctx.moveTo(left,y(cursor));
    ctx.lineTo(limit,y(cursor));
    ctx.setLineDash([4,3]);
    ctx.strokeStyle='#255e56';
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function paintSpatial(canvas,survey,active,cursor,angle) {
    const screen=typeDrawingContext(canvas);
    if(!screen) return;
    const {ctx,width,height}=screen;
    const coords=survey.sites.map(site=>site.coordinate);
    const limits=[0,1].map(i=>[Math.min(...coords.map(c=>c[i])),Math.max(...coords.map(c=>c[i]))]);
    const radius=Math.min(width*.72,height*1.2);
    const yaw=angle*Math.PI/180;
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const aspect=survey===data.mississippi?Math.cos(29*Math.PI/180):1;
    const span=Math.max((limits[0][1]-limits[0][0])*aspect,limits[1][1]-limits[1][0]);
    const plane=([east,north],depth=0)=>{
      const x=(east-(limits[0][0]+limits[0][1])/2)*aspect/span;
      const y=(north-(limits[1][0]+limits[1][1])/2)/span;
      return [width/2+(x*cos+y*sin)*radius,height*.32+(x*sin-y*cos)*radius*.39+depth/survey.depth*height*.44];
    };
    const segment=(a,b,color)=>{
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=color;ctx.stroke();
    };
    ctx.fillStyle='#183838';
    ctx.fillRect(0,0,width,height);
    for(let i=-1;i<=5;i++) {
      const [east,north]=limits.map(([a,b])=>mix(a,b,i/4));
      const [[x0,x1],[y0,y1]]=limits;
      segment(plane([east,mix(y0,y1,-.25)]),plane([east,mix(y0,y1,1.25)]),'#92b4aa42');
      segment(plane([mix(x0,x1,-.25),north]),plane([mix(x0,x1,1.25),north]),'#92b4aa42');
    }
    for(const site of [...survey.sites].sort((a,b)=>plane(a.coordinate)[1]-plane(b.coordinate)[1])) {
      const selected=site===active;
      const a=plane(site.coordinate);
      if(site.axisDepth) {
        const [top,base]=site.axisDepth.map(depth=>siteDepth(site,depth));
        ctx.lineWidth=1;
        segment(a,plane(site.coordinate,top),'#769c91');
        ctx.lineWidth=selected?4:2;
        segment(plane(site.coordinate,top),plane(site.coordinate,base),selected?'#a1e0cc':'#67938c');
        ctx.lineWidth=selected?7:5;
        for(const [from,to,key] of site.zones??[]) {
          segment(plane(site.coordinate,siteDepth(site,from)),plane(site.coordinate,siteDepth(site,to)),lithology[key]);
        }
        ctx.lineWidth=1;
        const points=site.markers??(site.plugs||[]).map(([,depth])=>[depth,'','fine']);
        for(const [depth,,key] of points) {
          const [x,y]=plane(site.coordinate,siteDepth(site,depth));
          ctx.fillStyle=markerColor[key];
          ctx.fillRect(x-3,y-2,6,4);
        }
        if(selected) {
          const [x,y]=plane(site.coordinate,siteDepth(site,cursor));
          ctx.strokeStyle='#fff3d6';
          ctx.strokeRect(x-5,y-4,10,8);
        }
      }
      ctx.fillStyle=site.status==='outcrop'?'#ffc379':selected?'#fff1c9':'#9fd7c8';
      ctx.beginPath();ctx.arc(...a,selected?4:3,0,Math.PI*2);ctx.fill();
      ctx.font='650 11px Segoe UI, system-ui';
      ctx.textAlign=a[0]<width/2?'right':'left';
      ctx.fillText(site.label,a[0]+(a[0]<width/2?-7:7),a[1]-7);
    }
    ctx.textAlign='left';
    ctx.font='11px Segoe UI, system-ui';
    ctx.fillStyle='#b9d7cd';
    ctx.fillText('Положение станций и глубина наблюдений',12,height-12);
  }

  const disposers=[];
  for(const survey of [data.mississippi,data.ferron]) {
    const card=node('article','','panel delta-evidence-card');
    const heading=node('h4',survey.title);
    const intro=node('p',survey.subtitle,'small');
    const sketch=node('canvas','','delta-spatial');
    sketch.setAttribute('role','img');
    sketch.setAttribute('aria-label',survey.title+' · 3D-положение опор и точек измерения');
    const rotation=node('input');
    Object.assign(rotation,{type:'range',min:'-80',max:'85',value:'-22'});
    rotation.setAttribute('aria-label','Поворот опор · '+survey.title);
    const rotateLabel=node('label','Поворот опор','delta-rotate');
    rotateLabel.append(rotation);
    const positions=node('p',survey.spatialNote,'small');
    const select=node('div','','delta-stations');
    select.setAttribute('aria-label','Станции · '+survey.title);
    select.setAttribute('role','group');
    const stage=node('div','','delta-selected');
    const geo=node('div','','delta-citations');
    sourceLinks(geo,[survey===data.ferron?'ugs-map':'boem-positions']);
    card.append(heading,intro,sketch,rotateLabel,positions,geo,select,stage);
    cards.append(card);
    let active,depth,trackCanvas,tracks;
    const buttons=new Map();
    for(const site of survey.sites) {
      const button=pressable(site.label,()=>choose(site),site.id===survey.start);
      buttons.set(site.id,button);
      select.append(button);
    }
    function repaint() {
      if(!active) return;
      paintSpatial(sketch,survey,active,depth,Number(rotation.value));
      paintDepth(trackCanvas,active,tracks,depth);
    }
    function choose(site) {
      active=site;
      tracks=fields(site);
      depth=site.markers?.[0][0]??site.plugs?.[0][1]??1;
      for(const [id,b] of buttons) b.setAttribute('aria-pressed',String(id===site.id));
      const siteTitle=node('h5',site.label);
      const facts=node('div','','delta-facts');
      for(const [value,label] of site.facts) {
        const fact=node('div');
        fact.append(node('strong',value),node('small',label));
        facts.append(fact);
      }
      trackCanvas=node('canvas','','delta-depth');
      trackCanvas.setAttribute('role','img');
      trackCanvas.setAttribute('aria-label',site.label+' · разрез и измерения по глубине');
      const selector=node('input');
      Object.assign(selector,{type:'range',min:site.range[0],max:site.range[1],step:.01,value:depth});
      selector.setAttribute('aria-label','Положение по разрезу · '+site.label);
      const live=node('output','','delta-depth-readout');
      function showDepth() {
        const label=(site.up?'Высота ':'Глубина ')+reading(depth)+' '+(site.unit==='ft'?'ft · '+reading(depth*ft)+' м':'м');
        const zone=(site.zones??[]).find(([from,to])=>depth>=from&&depth<to);
        const marker=site.markers?.find(([position,,kind])=>kind!=='confirmed'&&Math.abs(position-depth)<.015);
        const nearest=tracks.map(track=>{
          const measured=track.values.filter(([,value])=>value!==null&&(!track.log||value>0));
          const point=measured.reduce((best,item)=>Math.abs(item[0]-depth)<Math.abs(best[0]-depth)?item:best,measured[0]);
          const tolerance=site.plugs?.length ? .016 : site.unit==='m' ? .075 : .32;
          if(!point||Math.abs(point[0]-depth)>tolerance) return '';
          return track.label.replace(' · log','')+' '+(point[1]<.001?scientific(point[1]):reading(point[1]))+' @ '+reading(point[0]);
        }).filter(Boolean);
        live.value=[label,zone?.[3],marker?.[1],...nearest].filter(Boolean).join(' · ');
        repaint();
      }
      selector.addEventListener('input',()=>{
        depth=Number(selector.value);
        showDepth();
      });
      trackCanvas.addEventListener('click',event=>{
        const {top,height}=trackCanvas.getBoundingClientRect();
        const fraction=clip((event.clientY-top-34)/(height-57),0,1);
        depth=Number(mix(site.range[0],site.range[1],site.up?1-fraction:fraction).toFixed(2));
        selector.value=depth;
        showDepth();
      });
      const sources=node('div','','delta-citations');
      sourceLinks(sources,site.sources);
      const method=wellSeries[site.id]?'ГК оцифрована с листа UGS. Точки k переданы из таблицы; пробелы — пропуски замеров. Литология обобщена по керновой колонке.':
        marineSeries[site.id]?'Профиль гамма-плотности снят с рисунка. Это измерения по извлечённому керну Geotek MSCL. Профиль φ и рентгенограммы доступны у авторов.':
        site.up?'φ определена по шлифу. k измерена минипермеаметром. Глубины скважин и высоты T9 имеют разные нули.':'Начальная φ образцов и коэффициент фильтрации K из консолидационных испытаний при давлении предконсолидации.';
      stage.replaceChildren(siteTitle,node('p',site.location,'small'),facts,node('p',site.summary),trackCanvas,selector,live,node('p',method,'small'),sources);
      if(site.plugs) {
        const table=node('table','','delta-measurements');
        const head=node('tr');
        for(const column of ['Образец',site.up?'Высота, ft':'Глубина, м','φ, %',site.up?'k, мД':'K, см/с']) head.append(node('th',column));
        const thead=node('thead');thead.append(head);table.append(thead);
        const body=node('tbody');
        for(const [sample,z,phi,k] of site.plugs) {
          const row=node('tr');
          for(const value of [sample,reading(z),reading(phi),site.up?reading(k):scientific(k)]) row.append(node('td',value));
          body.append(row);
        }
        table.append(body); stage.append(table);
      }
      if(site.asset) {
        const view=node('details','','delta-original');
        const synopsis=node('summary',site.asset==='mississippi'?'Опубликованные профили кернов, рис. 3':'Керновая колонка и каротаж UGS');
        const img=node('img');
        img.src=assets[site.asset];
        img.loading='lazy';
        img.alt=site.asset==='mississippi'?'Duxbury и др., 2024, рис. 3. Гамма-плотность, пористость и зернистость восьми кернов. CC BY 4.0.':'Исходный лист UGS с керновой колонкой, ГК и проницаемостью '+site.label;
        view.append(synopsis,img);
        if(site.asset==='mississippi') view.append(node('p','Duxbury и др., 2024, рис. 3, CC BY 4.0.','small'));
        stage.append(view);
      }
      showDepth();
    }
    const observer=new ResizeObserver(repaint);
    observer.observe(sketch);
    disposers.push(()=>observer.disconnect());
    rotation.addEventListener('input',repaint);
    choose(survey.sites.find(site=>site.id===survey.start));
  }
  return {panel,destroy(){for(const dispose of disposers) dispose();}};
}
