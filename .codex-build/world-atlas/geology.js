const materials = {
  plain:{color:'#a4ad75',label:'Пойма'},
  water:{color:'#3aa4bc',label:'Вода'},
  sand:{color:'#dcb06b',label:'Русловой песок'},
  mud:{color:'#8e7774',label:'Глинистое заполнение'},
  cap:{color:'#aab990',label:'Перекрывающие осадки'},
  bed:{color:'#9d8665',label:'Окружающие породы'},
  low:{color:'#5e7063',label:'Подстилающие породы'},
  shale:{color:'#6d685b'},
  silt:{color:'#b09169'},
  soil:{color:'#baaa82'}
};
const planPadding=20;
const extents={left:-4.8,right:4.8,side:2.46,base:-1.35};
const formatNumber = value => value.toLocaleString('ru-RU',{maximumFractionDigits:3});
const mix = (from,to,t) => from+(to-from)*t;
const clip = (value,lower,upper) => Math.max(lower,Math.min(upper,value));

function modelFor(record) {
  const braid=record.riverStyle.includes('Разветвлённое')&&!record.riverStyle.includes('/');
  const multi=record.riverStyle==='Многорукавное';
  const sinuous=record.riverStyle==='Извилистое';
  const simple=record.riverStyle==='Слабоизвилистое';
  const valley=record.riverStyle==='Врезанная долина';
  const mudKind=record.id==='ganges'?'drape':record.id==='moragot'?'core':null;
  const wavelength=record.id==='ganges'?1.16:1.03;
  const amplitude=sinuous?.98:simple?.44:valley?.48:.29;
  const streams=[{
    center:x=>amplitude*Math.sin(x*wavelength+.23)+.15*Math.sin(1.73*x-.45),
    width:valley?.92:braid?.36:multi?.39:.56,depth:valley?.74:.62
  }];
  if(braid||multi) {
    streams.push({center:x=>.82+.27*Math.sin(x*1.22-.41),width:braid?.37:.34,depth:.43});
    streams.push({center:x=>-.93+.24*Math.sin(x*.95+1.6),width:braid?.33:.29,depth:.41});
  }
  const byKind=kind=>record.metrics.find(metric=>metric.kind===kind);
  const channelWidth=byKind('channel-width');
  const reliefDepth=byKind('surface-channel-depth');
  const depthMetric=byKind('channel-depth')??byKind('thalweg-depth')??reliefDepth;
  const scaled=Boolean(channelWidth?.min&&channelWidth?.max&&depthMetric?.max);
  const width=scaled?(channelWidth.min+channelWidth.max)/2:0;
  const depth=scaled?(depthMetric===reliefDepth?(reliefDepth.min+reliefDepth.max)/2:depthMetric.max):0;
  const xPerUnit=scaled?width/(2*streams[0].width):0;
  const surfaceOffset=record.id==='ganges'?.47:0;
  const zPerUnit=scaled?depth/(streams[0].depth+surfaceOffset):0;
  return {streams,mudKind,xPerUnit,zPerUnit,scaled,width,surfaceOffset,depth};
}

class RiverViewer {
  constructor(canvas,inset) {
    this.inset=inset;
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.angle=25;
    this.tilt=34;
    this.slice=71;
    this.phase='river';
    this.view='volume';
    this.frame=0;
    this.model=null;
    this.drag=null;
    new ResizeObserver(()=>this.schedule()).observe(canvas);
  }
  setRecord(record) {
    this.model=modelFor(record);
    this.meshKey=null;
    this.schedule();
  }
  schedule() {
    if (!this.frame) this.frame=requestAnimationFrame(()=>{
      this.frame=0;
      this.paint();
    });
  }
  get cut() {return mix(extents.left,extents.right,this.slice/100);}
  get covered(){return this.phase==='cover';}
  get layerZ(){return this.covered?.47:0;}
  channelAt(x,y) {
    let depth=0;
    let mudDepth=0;
    for (const stream of this.model.streams) {
      const offset=(y-stream.center(x))/stream.width;
      const lens=Math.max(0,1-offset*offset)*stream.depth;
      if(lens>depth) {
        depth=lens;
        mudDepth=0;
        if(this.covered&&this.model.mudKind==='drape') mudDepth=lens*(.57-.07*offset);
        if(this.covered&&this.model.mudKind==='core'&&offset>-.14&&offset<.23) mudDepth=lens;
      }
    }
    return {depth,mudDepth};
  }
  drawPolygon(points,fill,lineWidth=0) {
    const ctx=this.ctx;
    ctx.beginPath();
    ctx.moveTo(...points[0].slice(0,2));
    for(const point of points.slice(1)) ctx.lineTo(...point.slice(0,2));
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
    if(lineWidth) {ctx.strokeStyle=fill;ctx.lineWidth=lineWidth;ctx.stroke();}
  }
  stroke(points,color,width=1,dash=[]) {
    const ctx=this.ctx;
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  text(text,x,y,{align='left',size=12,weight=500,color='#304b41'}={}) {
    const ctx=this.ctx;
    ctx.font=weight+' '+size+'px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle=color;
    ctx.textAlign=align;
    ctx.fillText(text,x,y);
  }
  paint() {
    if(!this.model||!this.ctx) return;
    const {width,height}=this.canvas.getBoundingClientRect();
    if(width<1||height<1) return;
    const dpr=Math.min(2,window.devicePixelRatio||1);
    const pixelW=Math.round(width*dpr),pixelH=Math.round(height*dpr);
    if(this.canvas.width!==pixelW||this.canvas.height!==pixelH) {
      this.canvas.width=pixelW;
      this.canvas.height=pixelH;
    }
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    this.ctx.clearRect(0,0,width,height);
    this.drawScene(width,height);
    if(this.view==='volume') this.insetSection();
  }
  drawScene(width,height,interactive=true) {
    if(this.view==='plan') this.plan(width,height);
    if(this.view==='section') this.section(width,height);
    if(this.view==='volume') this.volume(width,height,interactive);
  }
  exportScene(context,width,height) {
    const screen=this.ctx;
    this.ctx=context;
    try {
      this.drawScene(width,height,false);
    } finally {
      this.ctx=screen;
    }
  }
  plan(width,height) {
    const pad=planPadding;
    const horizontal=width-pad*2;
    const vertical=height-68;
    const x=value=>pad+(value-extents.left)/(extents.right-extents.left)*horizontal;
    const y=value=>32+(value+extents.side)/(extents.side*2)*vertical;
    const ctx=this.ctx;
    ctx.fillStyle=this.covered?materials.cap.color:materials.plain.color;
    ctx.fillRect(pad,32,horizontal,vertical);
    for(let i=1;i<8;i++){
      const xx=pad+i*horizontal/8;
      this.stroke([[xx,32],[xx,32+vertical]],'#ecf3eab0',.7);
    }
    for(let j=1;j<5;j++){
      const yy=32+j*vertical/5;
      this.stroke([[pad,yy],[width-pad,yy]],'#ecf3eab0',.7);
    }
    for(const stream of this.model.streams) {
      const a=[],b=[],centre=[];
      for(let i=0;i<=100;i++) {
        const sample=mix(extents.left,extents.right,i/100);
        const middle=stream.center(sample);
        a.push([x(sample),y(middle-stream.width)]);
        b.push([x(sample),y(middle+stream.width)]);
        centre.push([x(sample),y(middle)]);
      }
      if(this.covered) {
        this.stroke(a,'#76522e',1.3,[4,5]);this.stroke(b,'#76522e',1.3,[4,5]);
      } else {
        this.drawPolygon(a.concat(b.reverse()),materials.sand.color);
        this.stroke(centre,this.phase==='river'?materials.water.color:'#a66832',
          this.phase==='river'?Math.max(4,stream.width*vertical*.24):1.2);
      }
    }
    const xpos=x(this.cut);
    this.stroke([[xpos,22],[xpos,43+vertical]],'#274a3d',1.5,[5,4]);
    this.text('А',xpos,17,{align:'center',weight:750});
    this.text('А′',xpos,56+vertical,{align:'center',weight:750});
    this.text('Вид сверху',pad,17,{size:12});
    const length=this.model.scaled?formatNumber(Math.round((extents.right-extents.left)*this.model.xPerUnit/10)*10)+' м':'условный масштаб';
    this.text(length,width-pad,57+vertical,{align:'right',size:11});
  }
  section(width,height) {
    const padLeft=44,padRight=22;
    const top=35,bottom=height-47;
    const zTop=.48,zBottom=extents.base;
    const x=value=>mix(padLeft,width-padRight,(value+extents.side)/(extents.side*2));
    const y=value=>mix(top,bottom,(zTop-value)/(zTop-zBottom));
    const left=x(-extents.side),right=x(extents.side);
    const fill=(a,b,color)=>{
      this.ctx.fillStyle=materials[color].color;
      this.ctx.fillRect(left,y(a),right-left,y(b)-y(a));
    };
    fill(.0,extents.base,'bed');
    fill(-.90,extents.base,'low');
    if(this.covered) fill(this.layerZ,0,'cap');
    else fill(.035,0,'plain');
    const columns=Array.from({length:281},(_,index)=>{
      const across=mix(-extents.side,extents.side,index/280);
      return {x:x(across),...this.channelAt(this.cut,across)};
    });
    const outline=key=>[[left,y(0)],...columns.map(point=>[point.x,y(-point[key])]),[right,y(0)]];
    this.drawPolygon(outline('depth'),materials[this.phase==='river'?'water':'sand'].color);
    if(columns.some(point=>point.mudDepth>0)) this.drawPolygon(outline('mudDepth'),materials.mud.color);
    const ground=this.layerZ;
    const depths=[ground,-.62,-1.24];
    const depthScale=this.model.scaled&&(!this.model.surfaceOffset||this.covered);
    for(const z of depths) {
      this.stroke([[left-4,y(z)],[right,y(z)]],'#425d5166',.8,z===ground?[]:[3,4]);
      if(depthScale) {
        this.text(formatNumber(Math.round((ground-z)*this.model.zPerUnit)),left-7,y(z)+4,{align:'right',size:11});
      }
    }
    this.text(depthScale?'Глубина, м':'Относительная глубина',left,19,{size:11});
    this.text('А',left,bottom+20,{weight:750});
    this.text('А′',right,bottom+20,{align:'right',weight:750});
    if(this.model.scaled) {
      const across=Math.round(extents.side*2*this.model.xPerUnit/10)*10;
      this.text('Ширина окна ≈ '+formatNumber(across)+' м',(left+right)/2,bottom+22,{align:'center',size:11});
    }
  }
  insetSection() {
    const canvas=this.inset;
    if(!canvas||canvas.clientWidth<1||canvas.clientHeight<1) return;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);
      canvas.height=Math.round(h*dpr);
    }
    const ctx=canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const surface=h*.35,base=h*.94;
    const depth=z=>surface+(base-surface)*z/(-extents.base);
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#223e38';
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle=materials.bed.color;
    ctx.fillRect(0,surface,w,base-surface);
    ctx.fillStyle=materials.low.color;
    ctx.fillRect(0,depth(.91),w,base-depth(.91));
    ctx.fillStyle=materials[this.covered?'cap':'plain'].color;
    ctx.fillRect(0,h*.21,w,surface-h*.21);
    for(let x=0;x<w;x+=1) {
      const column=this.channelAt(this.cut,mix(-extents.side,extents.side,x/w));
      if(column.depth<=0) continue;
      ctx.fillStyle=materials[this.phase==='river'?'water':'sand'].color;
      ctx.fillRect(x,surface,1.1,depth(column.depth)-surface);
      if(column.mudDepth>0) {
        ctx.fillStyle=materials.mud.color;
        ctx.fillRect(x,surface,1.1,depth(column.mudDepth)-surface);
      }
    }
    ctx.strokeStyle='#eef9e58f';
    ctx.lineWidth=1;
    ctx.beginPath();
    ctx.moveTo(0,h*.21);
    ctx.lineTo(w,h*.21);
    ctx.stroke();
  }

  mesh() {
    const {left,side,base}=extents;
    const far=this.cut;
    const faces=[];
    const push=(points,colour,normal,shade)=>faces.push({points,colour,normal,shade});
    const strata=[
      ['low',base,-1.09],['shale',-1.09,-.86],['silt',-.86,-.65],
      ['low',-.65,-.48],['bed',-.48,-.22],['soil',-.22,0]
    ];
    const boundary=(z,x,y)=>z===0||z===base?z:
      z+.034*Math.sin(x*1.07+.53*y+z*5)+.014*Math.cos(2.2*x-y);
    const cutsAt=x=>{
      const points=Array.from({length:15},(_,i)=>mix(-side,side,i/14));
      for(const stream of this.model.streams) {
        const mid=stream.center(x);
        for(const offset of [-1,-.89,-.57,-.22,.16,.55,.87,1]) {
          points.push(clip(mid+offset*stream.width,-side,side));
        }
      }
      return points.sort((a,b)=>a-b);
    };
    const end=(xx,a,b,lower,upper,colour,sign,shade)=>{
      if(upper-lower<.001) return;
      push([[xx,a,lower],[xx,b,lower],[xx,b,upper],[xx,a,upper]],colour,[sign,0],shade);
    };
    for(let i=0;i<61;i++){
      const a=mix(left,far,i/61),b=mix(left,far,(i+1)/61);
      const mid=(a+b)/2;
      for(const y of [-side,side]) {
        const normal=[0,Math.sign(y)];
        const shade=(y>0?.87:.68)+.037*Math.cos(mid*1.2);
        for(const [colour,low,high] of strata) {
          push([[a,y,boundary(low,a,y)],[b,y,boundary(low,b,y)],[b,y,boundary(high,b,y)],[a,y,boundary(high,a,y)]],
            colour,normal,shade);
        }
        if(this.covered) {
          push([[a,y,0],[b,y,0],[b,y,this.layerZ],[a,y,this.layerZ]],'cap',normal,shade);
        }
      }
      const leftCuts=cutsAt(a),rightCuts=cutsAt(b);
      const elevation=this.layerZ;
      for(let j=0;j<leftCuts.length-1;j++) {
        const ya=leftCuts[j],yb=rightCuts[j],yc=rightCuts[j+1],yd=leftCuts[j+1];
        const row=(ya+yb+yc+yd)/4;
        const sample=this.channelAt(mid,row);
        let colour=this.covered?'cap':'plain';
        if(!this.covered&&sample.depth>.015) {
          colour=this.phase==='river'&&sample.depth>.17?'water':'sand';
        }
        const variance=.042*Math.sin(mid*1.35+row*1.25)+.036*Math.cos(row*3.1-mid*1.78)
          +.018*Math.sin(row*8.1+mid*4.2);
        const shade=(colour==='water'?1.06:.975)+variance;
        push([[a,ya,elevation],[b,yb,elevation],[b,yc,elevation],[a,yd,elevation]],colour,[0,0],shade);
      }
    }
    for(const [x,sign,shade] of [[left,-1,.78],[far,1,1]]) {
      for(let j=0;j<103;j++) {
        const a=mix(-side,side,j/103),b=mix(-side,side,(j+1)/103);
        const mid=(a+b)/2;
        const sample=this.channelAt(x,mid);
        for(const [colour,low,high] of strata) {
          end(x,a,b,boundary(low,x,mid),Math.min(boundary(high,x,mid),-sample.depth),colour,sign,shade);
        }
        const exposed=this.phase==='river'?'water':'sand';
        end(x,a,b,-sample.depth,-sample.mudDepth,exposed,sign,shade);
        end(x,a,b,-sample.mudDepth,0,'mud',sign,shade);
        if(this.covered) {
          end(x,a,b,0,this.layerZ*.43,'soil',sign,shade*.89);
          end(x,a,b,this.layerZ*.43,this.layerZ,'cap',sign,shade);
        }
      }
    }
    return faces;
  }

  volume(width,height,interactive) {
    const ctx=this.ctx;
    const theta=this.angle*Math.PI/180;
    const incline=this.tilt*Math.PI/180;
    const sx=Math.sin(theta),cx=Math.cos(theta);
    const sinTilt=Math.sin(incline),cosTilt=Math.cos(incline);
    const far=this.cut;
    const center=(extents.left+far)/2;
    const size=Math.min(width/11.0,height/6.75);
    const project=([x,y,z])=>{
      const dx=x-center;
      const offset=dx*cx-y*sx;
      const depth=dx*sx+y*cx;
      return [width/2+offset*size,height*.47+(depth*sinTilt-z*cosTilt)*size,
        depth*cosTilt+z*sinTilt];
    };
    const backdrop=ctx.createRadialGradient(width*.39,height*.40,20,width*.48,height*.50,width*.69);
    backdrop.addColorStop(0,'#2d5146');
    backdrop.addColorStop(.64,'#133730');
    backdrop.addColorStop(1,'#092322');
    ctx.fillStyle=backdrop;
    ctx.fillRect(0,0,width,height);
    const floorZ=extents.base-.14;
    for(let t=-13;t<=13;t++) {
      const weight=t%4===0?'#a0c2ad2b':'#a0c2ad14';
      this.stroke([project([t,-13,floorZ]).slice(0,2),project([t,13,floorZ]).slice(0,2)],weight);
      this.stroke([project([-13,t,floorZ]).slice(0,2),project([13,t,floorZ]).slice(0,2)],weight);
    }
    ctx.save();
    ctx.translate(width/2,height*.66);
    ctx.scale(Math.min(width*.43,size*5.4),Math.min(height*.19,size*1.45));
    const cast=ctx.createRadialGradient(0,0,0,0,0,1);
    cast.addColorStop(0,'#031815cc');
    cast.addColorStop(1,'#03181500');
    ctx.fillStyle=cast;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();

    const key=this.phase+'-'+this.slice;
    if(this.meshKey!==key) {
      this.meshKey=key;
      this.faces=this.mesh();
    }
    const polygons=this.faces.filter(({normal})=>normal[0]===0&&normal[1]===0||normal[0]*sx+normal[1]*cx>0)
      .map(({points,colour,shade})=>{
        const p=points.map(project);
        const order=p.reduce((sum,point)=>sum+point[2],0)/p.length;
        return {colour,shade,p,order};
      }).sort((a,b)=>a.order-b.order);
    const cache=new Map();
    for(const {p,colour,shade} of polygons) {
      const light=Math.round(shade*100)/100;
      const tone=colour+light;
      if(!cache.has(tone)) {
        const hex=materials[colour].color;
        const rgb=[1,3,5].map(i=>Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*light)));
        cache.set(tone,'rgb('+rgb.join(',')+')');
      }
      this.drawPolygon(p,cache.get(tone),.65);
    }
    const a=project([far,-extents.side,this.layerZ]);
    const b=project([far,extents.side,this.layerZ]);
    this.stroke([a.slice(0,2),b.slice(0,2)],'#eaf4c8',1.35,[5,4]);
    this.text('А',a[0],a[1]-9,{align:'center',weight:750,color:'#f5f3d5'});
    this.text('А′',b[0],b[1]-9,{align:'center',weight:750,color:'#f5f3d5'});
    if(interactive) {
      const hint=width<450?'Поворот касанием или ползунком':'Мышь или стрелки для поворота';
      this.text(hint,13,height-13,{size:11,color:'#c5e4d5'});
    }
  }
}
