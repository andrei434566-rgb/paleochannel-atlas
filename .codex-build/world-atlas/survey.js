function createSurveyView(cases) {
  const container=$('#survey-view'),canvas=$('#survey-canvas');
  const context=canvas.getContext('2d'),layers=$('#survey-layers');
  const colors={reference:'#72c7d9',observed:'#f1cf75',inferred:'#ec9f91',offshore:'#b7a6eb'};
  const enabledByCase=new Map();
  let record=null,frame=0;

  function dimensions(width,height,survey) {
    const rotate=([x,y])=>survey.landscape?[y,-x]:[x,y];
    const [a,b]=survey.bounds.map(rotate);
    const left=Math.min(a[0],b[0]),right=Math.max(a[0],b[0]);
    const bottom=Math.min(a[1],b[1]),top=Math.max(a[1],b[1]);
    const inset=width<500?19:33;
    const scale=Math.min((width-2*inset)/(right-left),(height-78)/(top-bottom));
    const boxWidth=(right-left)*scale,boxHeight=(top-bottom)*scale;
    const x0=(width-boxWidth)/2,y0=(height-22-boxHeight)/2;
    const screen=([x,y])=>[x0+(x-left)*scale,y0+(top-y)*scale];
    return {x0,y0,boxWidth,boxHeight,scale,left,right,top,bottom,screen,
      project:point=>screen(rotate(point))};
  }
  function trace(ctx,points,color,width,dash=[]) {
    ctx.beginPath();
    points.forEach(([x,y],i)=>i===0?ctx.moveTo(x,y):ctx.lineTo(x,y));
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function label(ctx,value,x,y,{align='left',size=12,color='#d8eee2'}={}) {
    ctx.font='650 '+size+'px "Segoe UI",sans-serif';
    ctx.fillStyle=color;
    ctx.textAlign=align;
    ctx.fillText(value,x,y);
  }
  function draw(ctx,width,height,item,enabled) {
    const survey=item.survey;
    const limits=dimensions(width,height,survey);
    const {x0,y0,boxWidth,boxHeight,scale,left,right,top,bottom,screen,project}=limits;
    const gridStep=[1,2,5,10,20,50,100,200,500].find(value=>value*scale>=43)??500;
    const gradient=ctx.createLinearGradient(0,0,width,height);
    gradient.addColorStop(0,'#123a36');
    gradient.addColorStop(1,'#0a2529');
    ctx.fillStyle=gradient;
    ctx.fillRect(0,0,width,height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0,y0,boxWidth,boxHeight);
    ctx.clip();
    if(survey.coast.length) {
      const edge=survey.coast.map(project);
      ctx.beginPath();
      ctx.moveTo(...edge[0]);
      for(const point of edge.slice(1)) ctx.lineTo(...point);
      ctx.lineTo(x0+boxWidth,edge.at(-1)[1]);
      ctx.lineTo(x0+boxWidth,edge[0][1]);
      ctx.closePath();
      ctx.fillStyle='#354e39';
      ctx.fill();
      trace(ctx,edge,'#96aea1',1.2);
    }
    for(let x=Math.ceil(left/gridStep)*gridStep;x<=right;x+=gridStep) {
      trace(ctx,[screen([x,bottom]),screen([x,top])],'#c5e4d326',1);
    }
    for(let y=Math.ceil(bottom/gridStep)*gridStep;y<=top;y+=gridStep) {
      trace(ctx,[screen([left,y]),screen([right,y])],'#c5e4d326',1);
    }
    ctx.lineJoin='round';
    ctx.lineCap='round';
    for(const layer of survey.layers) {
      if(!enabled.has(layer.id)) continue;
      const dashed=layer.style==='inferred';
      for(const line of layer.paths) {
        trace(ctx,line.map(project),colors[layer.style],layer.style==='observed'?3:2,dashed?[5,5]:[]);
      }
    }
    ctx.restore();
    ctx.strokeStyle='#a3d4bf58';
    ctx.lineWidth=1;
    ctx.strokeRect(x0,y0,boxWidth,boxHeight);
    const captions=[];
    for(const point of survey.landmarks) {
      const [x,y]=project(point.position);
      ctx.beginPath();
      ctx.arc(x,y,3.2,0,2*Math.PI);
      ctx.fillStyle='#f4efdf';
      ctx.fill();
      const align=survey.landscape?'center':point.side==='left'?'right':'left';
      const size=width<460?10:12;
      ctx.font='650 '+size+'px "Segoe UI",sans-serif';
      const textWidth=ctx.measureText(point.label).width;
      const textX=survey.landscape?clip(x,8+textWidth/2,width-8-textWidth/2):x+(point.side==='left'?-7:7);
      const left=align==='center'?textX-textWidth/2:align==='left'?textX:textX-textWidth;
      let textY=y-8;
      while(captions.some(caption=>Math.abs(caption.y-textY)<=size+1&&
        left<caption.right+4&&left+textWidth>caption.left-4)) textY-=size+3;
      captions.push({left,right:left+textWidth,y:textY});
      if(textY<y-8) trace(ctx,[[x,y-4],[textX,textY+3]],'#c3d9cb94',1);
      ctx.lineWidth=3.6;
      ctx.strokeStyle='#0b2529';
      ctx.textAlign=align;
      ctx.strokeText(point.label,textX,textY);
      label(ctx,point.label,textX,textY,{align,size});
    }
    const maximum=(width*.27)/scale;
    const bar=[1,2,5,10,20,50,100,200,500].findLast(value=>value<=maximum)??1;
    const end=13+bar*scale;
    trace(ctx,[[13,height-14],[end,height-14]],'#e5efe7',2);
    label(ctx,formatNumber(bar)+' км',13,height-23,{size:11});
    label(ctx,survey.landscape?'Север →':'↑ Север',width-13,22,{align:'right',size:11});
  }
  function schedule() {
    if(frame) return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(!record||container.hidden||!context) return;
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(!width||!height) return;
      const density=Math.min(devicePixelRatio||1,2);
      canvas.width=Math.round(width*density);
      canvas.height=Math.round(height*density);
      context.setTransform(density,0,0,density,0,0);
      draw(context,width,height,record,enabledByCase.get(record.id));
    });
  }
  $('#survey-png').addEventListener('click',()=>{
    if(!record) return;
    const item=record,enabled=enabledByCase.get(item.id);
    downloadSnapshot({
      title:item.name,
      subtitle:'Трасса по публикации · локальная схема',
      notes:[item.survey.method,item.survey.source,item.survey.sourceUrl],
      legend:item.survey.layers.filter(layer=>enabled.has(layer.id))
        .map(layer=>({label:layer.label,color:colors[layer.style]})),
      draw:(ctx,width,height)=>draw(ctx,width,height,item,enabled),
      filename:item.name+' — трасса.png'
    });
  });
  new ResizeObserver(schedule).observe(canvas);

  return {
    setRecord(item,visible) {
      container.hidden=!visible;
      if(!visible) return;
      if(item!==record) {
        record=item;
        const survey=item.survey;
        if(!enabledByCase.has(item.id)) {
          enabledByCase.set(item.id,new Set(survey.layers.map(layer=>layer.id)));
        }
        const enabled=enabledByCase.get(item.id);
        layers.replaceChildren(...survey.layers.map(layer=>{
          const button=pressable(layer.label,()=>{
            if(!enabled.delete(layer.id)) enabled.add(layer.id);
            button.setAttribute('aria-pressed',String(enabled.has(layer.id)));
            schedule();
          },enabled.has(layer.id));
          button.classList.add('survey-layer');
          button.dataset.lineStyle=layer.style;
          button.style.setProperty('--stroke',colors[layer.style]);
          return button;
        }));
        $('#survey-takeaway').textContent=survey.takeaway;
        $('#survey-method').textContent=survey.method;
        const source=$('#survey-source');
        source.href=survey.sourceUrl;
        source.textContent=survey.source;
        const other=$('#survey-other');
        other.href=recordHash(survey.other,'trace');
        other.textContent='Смотреть также · '+cases.get(survey.other).name;
      }
      schedule();
    }
  };
}
