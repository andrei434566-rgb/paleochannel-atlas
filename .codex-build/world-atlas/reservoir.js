function createReservoirWorkspace(records) {
  const cases=records.filter(item=>item.reservoir);
  const index=new Map(cases.map(item=>[item.id,item]));
  const list=$('#analog-list'),detail=$('#analog-details'),search=$('#analog-search'),task=$('#analog-task');
  const analogPanel=$('#reservoir-analogs'),projectPanel=$('#reservoir-project');
  const analogLink=$('#reservoir-analogs-link'),projectLink=$('#reservoir-project-link');
  const samaraPanel=$('#reservoir-samara'),samaraLink=$('#reservoir-samara-link');
  let samara;
  const scales={field:'Месторождение',regional:'Региональное исследование',outcrop:'Обнажения'};
  const tasks=[
    ['','Любая задача'],['geometry','Геометрия песчаных тел'],['properties','Качество коллектора'],
    ['connectivity','Связность и барьеры'],['petroleum','Флюиды и нефтегазовая система']
  ];
  const regionButtons=new Map();
  let scope='all',selected=index.get('kalch')??cases[0];
  const regional=item=>item.region.startsWith('Россия ·');

  for(const [id,label] of tasks) addOption(task,id,label);
  for(const [id,label] of [['all','Все'],['ru','Россия'],['world','Зарубежные']]) {
    const button=pressable(label,()=>{
      scope=id;
      for(const [key,entry] of regionButtons) entry.setAttribute('aria-pressed',String(key===scope));
      render();
    },id===scope);
    regionButtons.set(id,button);
    $('#analog-regions').append(button);
  }
  search.addEventListener('input',()=>render());
  task.addEventListener('change',()=>render());

  function matches(item) {
    return (scope==='all'||regional(item)===(scope==='ru'))&&
      (!task.value||item.reservoir.themes.includes(task.value))&&
      normalize([item.name,item.region,item.reservoir.target,item.reservoir.basin].join(' ')).includes(normalize(search.value));
  }
  function sourceLinks(item,indices) {
    const holder=node('p','','analog-citations');
    for(const index of indices) {
      const source=item.sources[index];
      holder.append(link(source.title,source.url));
    }
    return holder;
  }
  function renderMetrics(item) {
    const section=node('section','','analog-measurements');
    const rows=node('dl');
    for(const measurement of item.metrics) {
      const source=item.sources[measurement.sourceIndex];
      const row=node('div');
      const value=node('dd',metricText(measurement));
      const basis=node('p',measurement.basis+' · '+measurement.locator,'small');
      basis.append(document.createTextNode(' · '),link(source.title,source.url));
      row.append(node('dt',measurement.label),value,basis);
      rows.append(row);
    }
    section.append(node('h4','Опубликованные измерения'),rows);
    return section;
  }
  function renderDetails(item) {
    if(!item) {
      detail.replaceChildren(node('p','По этим фильтрам нет аналогов.','panel empty-state'));
      return;
    }
    const info=item.reservoir;
    const card=node('article','','panel analog-card');
    const heading=node('h3',item.name);
    heading.id='analog-title';
    heading.tabIndex=-1;
    const header=node('header','','analog-header');
    const actions=node('div','','analog-actions');
    const atlas=node('a','Открыть в атласе','button light');
    atlas.href=recordHash(item.id,'volume');
    const attach=node('button','Добавить к участку','button light');
    attach.type='button';
    attach.addEventListener('click',()=>{
      if(!project.analogs.includes(item.id)) project.analogs.push(item.id);
      saveProject();
      renderProjectAnalogs();
      renderAttachment();
      announce('Аналог добавлен к паспорту участка: '+item.name);
    });
    function renderAttachment() {
      const attached=project.analogs.includes(item.id);
      attach.disabled=attached;
      attach.textContent=attached?'Добавлен к участку':'Добавить к участку';
    }
    renderAttachment();
    actions.append(atlas,attach);
    const comparable=['permeability','porosity','effective-thickness','belt-width']
      .find(kind=>item.metrics.some(measure=>measure.kind===kind));
    if(comparable) {
      const compare=node('a','Сравнить измерения','button light');
      compare.href='#compare/all/'+comparable;
      actions.append(compare);
    }
    if(item.id==='volga-ural-visean') {
      const real=node('a','Скважины вокруг Новокуйбышевска','button');
      real.href='#reservoir/samara';
      const example=node('a','Пример для Новокуйбышевска','button light');
      example.href='#reservoir/'+item.id+'/demo';
      actions.append(real,example);
    }
    const tags=node('p',scales[info.scale]+' · '+info.fluid,'analog-type');
    header.append(tags,heading,node('p',info.basin+' · '+info.target,'analog-target'),actions);
    const evidence=node('div','','analog-evidence');
    for(const [key,title] of [['geometry','Геометрия'],['properties','ФЕС и связность'],['petroleum','Нефтегазоносность']]) {
      const unit=node('section','','analog-evidence-unit');
      unit.dataset.axis=key;
      unit.append(node('h4',title),node('p',info[key].text),sourceLinks(item,info[key].sources));
      evidence.append(unit);
    }
    const transfer=node('div','','analog-transfer');
    transfer.append(node('h4','Что применить в прогнозе'),node('p',info.transfer),
      node('h4','Что проверить на своих данных'),node('p',info.check));
    card.append(header,evidence);
    if(item.metrics.length) card.append(renderMetrics(item));
    card.append(transfer);
    if(item.id==='volga-ural-visean') card.append(renderNovokuibyshevskExample(item.sources[0]));
    detail.replaceChildren(card);
  }
  function render(preferred=selected) {
    const visible=cases.filter(matches);
    selected=visible.includes(preferred)?preferred:visible[0]??null;
    $('#analog-count').textContent=visible.length+' / '+cases.length;
    list.replaceChildren(...visible.map(item=>{
      const li=node('li');
      const entry=node('a','','analog-choice');
      entry.href='#reservoir/'+item.id;
      if(item===selected) entry.setAttribute('aria-current','true');
      entry.append(node('strong',item.name),node('span',item.reservoir.target));
      li.append(entry);
      return li;
    }));
    renderDetails(selected);
  }

  const fields=[
    {id:'geometry',group:'reservoir',label:'Геометрия песчаного тела',
      help:'Корреляция по ГИС, привязка скважин к сейсмике, карты мощности и фаций.'},
    {id:'properties',group:'reservoir',label:'Фильтрационно-ёмкостные свойства',
      help:'Пористость, проницаемость и эффективная мощность по керну и ГИС с местными порогами отсечения.'},
    {id:'connectivity',group:'reservoir',label:'Связность и барьеры',
      help:'Песчаные тела и перемычки, межскважинные давления или интерференция.'},
    {id:'trap',group:'petroleum',label:'Ловушка и покрышка',
      help:'Замыкание или выклинивание, целостность покрышки, разломы и контакты.'},
    {id:'charge',group:'petroleum',label:'Источник, миграция и время',
      help:'Зрелость источника, путь миграции и время зарядки относительно формирования ловушки.'},
    {id:'fluid',group:'petroleum',label:'Флюид и испытание',
      help:'Калибровка насыщения, пластовые давления, пробы флюида и испытания целевого интервала.'}
  ];
  const statusNames={
    unknown:'Нет данных',indirect:'Косвенные признаки',confirmed:'Подтверждено',conflict:'Есть противоречие'
  };
  const storageKey='paleochannels.reservoir-project.v1';
  let saved={};
  try {saved=JSON.parse(localStorage.getItem(storageKey))??{};} catch {}
  const project={
    name:typeof saved.name==='string'?saved.name:'',
    analogs:Array.isArray(saved.analogs)?[...new Set(saved.analogs)].filter(id=>index.has(id)):[],
    findings:Object.fromEntries(fields.map(({id})=>{
      const recorded=saved.findings?.[id];
      return [id,{status:Object.hasOwn(statusNames,recorded?.status)?recorded.status:'unknown',
        reference:typeof recorded?.reference==='string'?recorded.reference:''}];
    })),
    intervals:saved.intervals
  };
  const form=$('#project-checks'),titleField=$('#project-name'),results=$('#project-results');
  const attachedList=node('div','','project-analogs');
  titleField.parentElement.after(attachedList);
  titleField.value=project.name;
  titleField.addEventListener('input',()=>{
    project.name=titleField.value;
    saveProject();
  });
  for(const field of fields) {
    const row=node('div','','project-check');
    const description=node('div');
    description.append(node('h4',field.label),node('p',field.help,'small'));
    const summary=node('label','','project-input');
    const status=node('select');
    status.setAttribute('aria-label','Статус: '+field.label);
    for(const [id,label] of Object.entries(statusNames)) addOption(status,id,label);
    status.value=project.findings[field.id].status;
    const reference=node('input');
    reference.type='text';
    reference.maxLength=280;
    reference.placeholder='Скважина, интервал или источник';
    reference.setAttribute('aria-label','Основание: '+field.label);
    reference.value=project.findings[field.id].reference;
    const write=()=>{
      project.findings[field.id]={status:status.value,reference:reference.value};
      row.dataset.status=effectiveStatus(project.findings[field.id]);
      saveProject();
      renderProjectResults();
    };
    status.addEventListener('change',write);
    reference.addEventListener('input',write);
    row.dataset.status=effectiveStatus(project.findings[field.id]);
    summary.append(node('span','Статус','sr-only'),status);
    row.append(description,summary,reference);
    form.append(row);
  }
  function saveProject() {
    try {
      localStorage.setItem(storageKey,JSON.stringify(project));
    } catch {
      $('#project-storage').textContent='Браузер не сохраняет записи для этого файла. Скачайте заполненный паспорт, чтобы сохранить данные.';
    }
  }
  function effectiveStatus(finding) {
    return finding.status==='confirmed'&&!finding.reference.trim()?'unreferenced':finding.status;
  }
  function renderProjectResults() {
    const names={reservoir:'Прогноз коллектора',petroleum:'Обоснование нефтегазоносности'};
    results.replaceChildren(...Object.entries(names).map(([group,label])=>{
      const subset=fields.filter(field=>field.group===group);
      const outstanding=subset.filter(field=>effectiveStatus(project.findings[field.id])!=='confirmed');
      const panel=node('section','','project-result');
      panel.append(node('h4',label),node('p','Подтверждено с основанием: '+(subset.length-outstanding.length)+' из '+subset.length));
      if(outstanding.length) {
        const pending=node('ul');
        for(const field of outstanding) {
          const state=effectiveStatus(project.findings[field.id]);
          const explanation=state==='unreferenced'?'укажите основание':statusNames[state].toLowerCase();
          pending.append(node('li',field.label+' — '+explanation));
        }
        panel.append(pending);
      } else panel.append(node('p','По введённым данным все три элемента имеют основание.','small'));
      return panel;
    }));
  }
  function renderProjectAnalogs() {
    attachedList.replaceChildren(node('h4','Аналоги для участка'));
    if(!project.analogs.length) {
      attachedList.append(node('p','Добавьте подходящие примеры из паспортов аналогов.','small'));
      return;
    }
    const chips=node('ul');
    for(const id of project.analogs) {
      const cell=node('li');
      const item=index.get(id);
      const entry=node('a',item.name);
      entry.href='#reservoir/'+id;
      const remove=node('button','×','selection-remove');
      remove.type='button';
      remove.setAttribute('aria-label','Убрать аналог: '+item.name);
      remove.addEventListener('click',()=>{
        project.analogs=project.analogs.filter(existing=>existing!==id);
        saveProject();
        renderProjectAnalogs();
        titleField.focus({preventScroll:true});
      });
      cell.append(entry,remove);
      chips.append(cell);
    }
    attachedList.append(chips);
  }
  const intervalScreen=createIntervalScreen(project.intervals,state=>{
    project.intervals=state;
    saveProject();
  });
  $('#project-download').addEventListener('click',()=>downloadJSON({
    format:'paleochannels-reservoir-project',version:1,area:project.name,
    analogs:project.analogs.map(id=>{
      const {name,region,sources}=index.get(id);
      return {id,name,region,sources};
    }),
    evidence:fields.map(({id,label,group})=>({id,label,group,...project.findings[id],
      evidenceStatus:effectiveStatus(project.findings[id])})),
    intervals:intervalScreen.export()
  },'Паспорт участка.json'));
  renderProjectAnalogs();
  renderProjectResults();

  return {
    show(key,view) {
      const working=key==='project';
      const field=key==='samara';
      analogPanel.hidden=working||field;
      projectPanel.hidden=!working;
      samaraPanel.hidden=!field;
      const active=working?projectLink:field?samaraLink:analogLink;
      for(const tab of [analogLink,samaraLink,projectLink]) tab.removeAttribute('aria-current');
      active.setAttribute('aria-current','page');
      if(field) {
        samara??=createSamaraB2(samaraPanel,samaraEvidence);
        samara.show(view);
        return;
      }
      if(working) {
        renderProjectAnalogs();
        renderProjectResults();
        return;
      }
      const requested=index.get(key);
      if(requested&&!matches(requested)) {
        scope='all';
        task.value='';
        search.value='';
        for(const [id,button] of regionButtons) button.setAttribute('aria-pressed',String(id===scope));
      }
      render(requested??selected);
      if(requested) {
        if(view==='demo'&&requested.id==='volga-ural-visean') {
          const demo=$('#samara-demo');
          demo.scrollIntoView({block:'start'});
          demo.focus({preventScroll:true});
          return;
        }
        const heading=$('#analog-title');
        heading?.focus({preventScroll:true});
        if(window.matchMedia('(max-width:680px)').matches) heading?.scrollIntoView({block:'start'});
      }
    }
  };
}

function createIntervalScreen(saved,save) {
  const form=$('#interval-screen'),rows=$('#interval-rows'),message=$('#interval-message'),result=$('#interval-result');
  const fields={rows,porosity:$('#cutoff-porosity'),permeability:$('#cutoff-perm'),sw:$('#cutoff-sw')};
  let report=null;
  for(const [key,input] of Object.entries(fields)) input.value=typeof saved?.[key]==='string'?saved[key]:'';
  const inputs=()=>Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value]));
  const numeric=value=>{
    const token=value?.trim()??'';
    return /^-?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(token)?Number(token.replace(',','.')):NaN;
  };
  const thickness=item=>item.base-item.top;
  const total=items=>items.reduce((sum,item)=>sum+thickness(item),0);
  const round=value=>Math.round(value*1e6)/1e6;
  const metres=value=>formatNumber(value)+' м';

  function calculate() {
    const settings=inputs();
    const minPorosity=fields.porosity.valueAsNumber,minPermeability=fields.permeability.valueAsNumber;
    const maxSw=settings.sw===''?null:fields.sw.valueAsNumber;
    const sample=[];
    for(const [index,line] of settings.rows.split(/\r?\n/).entries()) {
      if(!line.trim()) continue;
      const tokens=line.trim().split('\t');
      if(!sample.length&&/^(?:кровля|top)(?:$|[\s,(])/iu.test(tokens[0])) continue;
      const [top,base,porosity,permeability,sw]=tokens.map(numeric);
      const percent=value=>Number.isFinite(value)&&value>=0&&value<=100;
      const valid=tokens.length>=4&&tokens.length<=5&&Number.isFinite(top)&&Number.isFinite(base)&&base>top&&
        percent(porosity)&&Number.isFinite(permeability)&&permeability>=0&&
        (tokens.length===4||!tokens[4].trim()||percent(sw));
      if(!valid) throw Error('Проверьте строку '+(index+1)+': нужны TVD кровли и подошвы, пористость и проницаемость.');
      sample.push({top,base,porosity,permeability,sw:Number.isFinite(sw)?sw:null,line:index+1});
    }
    if(!sample.length) throw Error('Добавьте хотя бы один интервал скважины.');
    sample.sort((a,b)=>a.top-b.top);
    for(let i=1;i<sample.length;i++) {
      if(sample[i].top<sample[i-1].base) {
        throw Error('Перекрываются строки '+sample[i-1].line+' и '+sample[i].line+'. Мощность была бы посчитана дважды.');
      }
    }
    const gross=total(sample);
    const reservoir=sample.filter(item=>passesReservoirCutoffs(item,minPorosity,minPermeability));
    const net=total(reservoir);
    const withSw=maxSw===null?null:total(reservoir.filter(item=>item.sw!==null&&item.sw<=maxSw));
    const missingSw=maxSw===null?null:total(reservoir.filter(item=>item.sw===null));
    return {rows:sample.length,gross:round(gross),net:round(net),netToGross:round(net/gross),
      withSw:withSw===null?null:round(withSw),missingSw:missingSw===null?null:round(missingSw)};
  }
  function paint() {
    result.replaceChildren();
    try {
      report=calculate();
      const values=[
        ['Мощность введённых интервалов',metres(report.gross)],
        ['Эффективная мощность по φ и k',metres(report.net)],
        ['Доля эффективной мощности',formatNumber(report.netToGross*100)+' %']
      ];
      if(report.withSw!==null) values.push(['Нетто по порогу Sw',metres(report.withSw)],['Нетто без данных Sw',metres(report.missingSw)]);
      for(const [label,value] of values) {
        const cell=node('div');
        cell.append(node('dt',label),node('dd',value));
        result.append(cell);
      }
      message.textContent='Обработано интервалов: '+report.rows+'.';
    } catch(error) {
      report=null;
      message.textContent=error.message;
    }
  }
  form.addEventListener('input',()=>{
    if(report) message.textContent='Данные изменились. Пересчитайте мощность.';
    report=null;
    result.replaceChildren();
    save({...inputs(),calculated:false});
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    paint();
    save({...inputs(),calculated:Boolean(report)});
  });
  if(saved?.calculated&&form.checkValidity()) paint();
  return {export:()=>{
    const settings=inputs();
    return settings.rows.trim()?{...settings,calculation:report}:null;
  }};
}

function passesReservoirCutoffs(item,porosity,permeability) {
  return item.porosity>=porosity&&item.permeability>=permeability;
}

function renderNovokuibyshevskExample(analogSource) {
  const demo=node('section','','samara-demo');
  demo.id='samara-demo';
  demo.tabIndex=-1;
  const title=node('h4','Новокуйбышевск · пример прогноза');
  const note=node('p','Учебный поперечник. Мощности, ФЕС и Sw в трёх колонках условные.');
  const steps=node('ol','','samara-steps');
  for(const [label,explanation] of [
    ['Привязать горизонт','В местных скважинах найти тульский репер и проследить подошву бобриковского интервала. Время сейсмических отражений увязать с глубиной.'],
    ['Проверить геометрию','Поперёк предполагаемой оси сопоставить врез, эффективную мощность и фации по керну и ГИС. Проверить альтернативу песчаного бара, если подошва тела не показывает размыва.'],
    ['Проверить флюид','Независимо оценить замыкание, покрышку и зарядку. Сопоставить Sw с пробами флюида, давлениями и испытаниями.']
  ]) {
    const line=node('li');
    line.append(node('strong',label),node('p',explanation));
    steps.append(line);
  }
  const columns=[
    {label:'А · предполагаемая ось',layers:[[3,20,120,45],[4,18,40,55],[3,9,.15,80],[2,16,5,null]]},
    {label:'Б · край тела',layers:[[4,16,12,65],[4,12,.6,50],[4,10,.08,null]]},
    {label:'В · межрусло',layers:[[2,13,.4,65],[10,8,.04,null]]}
  ].map(column=>({...column,layers:column.layers.map(([height,porosity,permeability,sw])=>
    ({height,porosity,permeability,sw}))}));
  const controls=node('div','','samara-controls');
  const porosity=node('input');
  porosity.type='range';
  porosity.min='8';
  porosity.max='22';
  porosity.value='15';
  porosity.id='samara-porosity';
  const porosityLabel=node('label','Мин. пористость ');
  const phi=node('output','15%');
  porosityLabel.htmlFor=porosity.id;
  porosityLabel.append(phi,porosity);
  const perm=node('select');
  perm.id='samara-permeability';
  for(const value of [.1,1,10,50]) addOption(perm,String(value),formatNumber(value)+' мД');
  perm.value='1';
  const permLabel=node('label','Мин. проницаемость ');
  permLabel.htmlFor=perm.id;
  permLabel.append(perm);
  controls.append(porosityLabel,permLabel,node('p','Условный порог Sw ≤ 60%.','small'));
  const chart=node('div','','samara-chart');
  chart.setAttribute('aria-live','polite');
  function update() {
    const cutoff=Number(porosity.value),k=Number(perm.value);
    phi.textContent=formatNumber(cutoff)+'%';
    chart.replaceChildren(...columns.map(column=>{
      const passed=column.layers.filter(item=>passesReservoirCutoffs(item,cutoff,k));
      const sum=layers=>layers.reduce((total,item)=>total+item.height,0);
      const net=sum(passed),gross=sum(column.layers);
      const lowSw=sum(passed.filter(item=>item.sw!==null&&item.sw<=60));
      const unknown=sum(passed.filter(item=>item.sw===null));
      const unit=node('div','','samara-column');
      const track=node('div','','samara-track');
      track.setAttribute('aria-hidden','true');
      const bar=node('span');
      bar.style.width=(100*net/gross)+'%';
      track.append(bar);
      unit.append(node('h5',column.label),track,
        node('p','Прошло φ и k: '+formatNumber(net)+' из '+formatNumber(gross)+' м.','samara-net'),
        node('p','По порогу Sw: '+formatNumber(lowSw)+' м · без данных Sw: '+formatNumber(unknown)+' м.','small'));
      return unit;
    }));
  }
  porosity.addEventListener('input',update);
  perm.addEventListener('change',update);
  const sources=node('p','','analog-citations');
  sources.append(link('Госгеолкарта N-39 · нижний карбон, с. 53–54',
    'https://www.geokniga.org/sites/geokniga/files/mapcomments/n-39-kazan-samara-gosudarstvennaya-geologicheskaya-karta-rossiyskoy-federac.pdf'),
    link('Ермолова и др. · региональные аналоги',analogSource.url));
  update();
  demo.append(title,note,steps,controls,chart,sources);
  return demo;
}
