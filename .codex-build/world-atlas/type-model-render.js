const typeFacies={
  sand:{color:'#e0ad64',highlight:'#ffd083',title:'Песок и песчаник',target:true},
  gravel:{color:'#c78446',highlight:'#ffa957',title:'Промытый песок и гравий',target:true},
  mixed:{color:'#8faaa2',highlight:'#6d8e88',title:'Смешанные фации'},
  mud:{color:'#455f69',highlight:'#39535e',title:'Ил и глина'},
  host:{color:'#849386',highlight:'#596e66',title:'Вмещающая толща'}
};

function typeBodyInterval(body,x,y) {
  let distance,along;
  if(body.centers) {
    along=(x-body.x)/(body.end-body.x);
    if(along<0||along>1) return null;
    const segment=along*(body.centers.length-1);
    const first=Math.min(body.centers.length-2,Math.floor(segment));
    const phase=segment-first;
    const center=mix(body.centers[first],body.centers[first+1],phase*phase*(3-2*phase));
    const taper=(.67+.33*Math.min(1,along*6,(1-along)*6))*(.94+.06*Math.cos(x*.086));
    distance=Math.abs(y-center)/(taper*body.radius);
  } else {
    const [cx,cy]=body.center;
    const [rx,ry]=body.radius;
    const angle=body.angle*Math.PI/180;
    const u=((x-cx)*Math.cos(angle)+(y-cy)*Math.sin(angle))/rx;
    const v=((y-cy)*Math.cos(angle)-(x-cx)*Math.sin(angle))/ry;
    distance=Math.hypot(u,v);
    along=(u+1)/2;
  }
  if(distance>=1) return null;
  const top=clip(body.depth+(body.dip??0)*(along-.28)+distance*distance*(body.centers?4:5),0,98);
  const base=Math.min(100,top+body.thickness*Math.pow(1-distance*distance,body.centers ? .7 : .6));
  return base-top>.6?{top,base}:null;
}

function typeCoordinates(orientation,axis,across) {
  return orientation==='cross'?[axis,across]:[across,axis];
}

function typeCanvas(width,height) {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  return canvas;
}

function typeSectionTexture(model, mapPoint, emphasis) {
  const width=308,depth=140;
  const canvas=typeCanvas(width,depth),ctx=canvas.getContext('2d');
  const occupied=new Uint8Array(depth),seen=new Uint8Array(model.bodies.length);
  const hosts=model.host==='rock'?['#a3a197','#817f79','#706d66','#525d58']:['#9caa93','#7e9488','#6e857b','#586e65'];
  const contrast=emphasis ? .72 : 1;
  ctx.fillStyle=hosts[3];
  ctx.fillRect(0,0,width,depth);
  for(let col=0;col<width;col++) {
    const [x,y]=mapPoint((col+.5)/width*100);
    const offset=2.1*Math.sin(x*.073+y*.051)+1.15*Math.cos(y*.09-x*.087);
    ctx.globalAlpha=contrast;
    const horizons=[0,25+offset,53+offset*.9,78+offset*.65];
    for(let i=0;i<3;i++) {
      const top=Math.round(horizons[i]*depth/100),base=Math.round(horizons[i+1]*depth/100);
      ctx.fillStyle=hosts[i];
      ctx.fillRect(col,top,1,base-top);
    }
    ctx.globalAlpha=1;
    occupied.fill(0);
    model.bodies.forEach((body,i)=>{
      const interval=typeBodyInterval(body,x,y);
      if(!interval) return;
      const top=Math.round(interval.top*depth/100),base=Math.round(interval.base*depth/100);
      const facies=typeFacies[body.material];
      ctx.fillStyle=emphasis?facies.highlight:facies.color;
      ctx.fillRect(col,top,1,base-top);
      if(base-top>4) {
        ctx.fillStyle=facies.target?'#5c402028':'#172d3329';
        const line=top+Math.round((base-top)*.58);
        ctx.fillRect(col,line,1,1);
      }
      occupied.fill(i+1,top,base);
    });
    for(const index of occupied) if(index) seen[index-1]=1;
  }
  return {canvas,visible:model.bodies.filter((_,i)=>seen[i])};
}

function typePlanTexture(model, orientation, emphasis) {
  const size=148;
  const canvas=typeCanvas(size,size),ctx=canvas.getContext('2d');
  for(let u=0;u<size;u++) for(let v=0;v<size;v++) {
    const [x,y]=typeCoordinates(orientation,(u+.5)*100/size,(v+.5)*100/size);
    const wave=Math.sin(x*.13+y*.09)*.04+Math.cos(y*.26-x*.21)*.025;
    const shore=57+12*Math.sin((y-18)*.052);
    const water=model.modern&&(model.terrain==='deep'||(model.terrain==='water'&&x>shore));
    ctx.fillStyle=water?'#366774':model.modern?'#769678':'#a7b39b';
    ctx.fillRect(u,v,1,1);
    let surface=null,depth=Infinity;
    for(const body of model.bodies) {
      const interval=typeBodyInterval(body,x,y);
      if(interval&&interval.top<=depth) {
        depth=interval.top;
        surface=body;
      }
    }
    if(surface) {
      const facies=typeFacies[surface.material];
      ctx.globalAlpha=model.modern ? (depth<12 ? .8 : .35) : (emphasis&&facies.target ? .85 : .46);
      const wetChannel=model.modern&&surface.centers&&depth<10&&model.terrain!=='deep';
      ctx.fillStyle=wetChannel?'#50a5ad':emphasis?facies.highlight:facies.color;
      ctx.fillRect(u,v,1,1);
    }
    ctx.globalAlpha=.14+wave;
    ctx.fillStyle=(u+v)%4===0?'#fff4c6':'#263b3a';
    ctx.fillRect(u,v,1,1);
    ctx.globalAlpha=1;
  }
  return canvas;
}

function typeDrawingContext(canvas) {
  const {width,height}=canvas.getBoundingClientRect();
  if(width<1||height<1) return null;
  const ratio=Math.min(devicePixelRatio||1,2);
  const w=Math.round(width*ratio),h=Math.round(height*ratio);
  if(canvas.width!==w||canvas.height!==h) {
    canvas.width=w;
    canvas.height=h;
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(ratio,0,0,ratio,0,0);
  return {ctx,width,height};
}

function paintTypeSection(canvas, section, orientation) {
  const screen=typeDrawingContext(canvas);
  if(!screen) return;
  const {ctx,width,height}=screen;
  const left=23,top=27,right=width-23,bottom=height-26;
  ctx.fillStyle='#173433';
  ctx.fillRect(0,0,width,height);
  ctx.drawImage(section.canvas,left,top,right-left,bottom-top);
  ctx.strokeStyle='#d3dacb77';
  ctx.strokeRect(left+.5,top+.5,right-left-1,bottom-top-1);
  ctx.fillStyle='#e6eedf';
  ctx.font='700 11px Segoe UI, system-ui';
  ctx.textAlign='left';
  ctx.fillText('А',left,18);
  ctx.textAlign='right';
  ctx.fillText('А′',right,18);
  ctx.fillStyle='#b4d1c5';
  ctx.font='11px Segoe UI, system-ui';
  ctx.textAlign='center';
  ctx.fillText(orientation==='cross'?'Поперёк основного переноса':'Вдоль основного переноса →',width/2,height-9);
}

function paintTypeVolume(canvas, textures, state) {
  const screen=typeDrawingContext(canvas);
  if(!screen) return;
  const {ctx,width,height}=screen;
  const yaw=state.angle*Math.PI/180;
  const tilt=31*Math.PI/180;
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const span=state.cut,across=state.orientation==='cross'?70:98,vertical=38;
  const acrossScreen=Math.abs(cos)*span+sin*across;
  const downScreen=(sin*span+Math.abs(cos)*across)*Math.sin(tilt)+vertical*Math.cos(tilt);
  const scale=Math.min((width-45)/acrossScreen,(height-71)/downScreen);
  const project=(u,v,z)=>{
    const along=u-span/2,side=(v/100-.5)*across;
    return [width/2+(along*cos-side*sin)*scale,
      height*.50+((along*sin+side*cos)*Math.sin(tilt)+(z/100-.5)*vertical*Math.cos(tilt))*scale];
  };
  const background=ctx.createRadialGradient(width*.44,height*.28,10,width*.52,height*.58,width*.8);
  background.addColorStop(0,'#345b53');
  background.addColorStop(1,'#102e30');
  ctx.fillStyle=background;
  ctx.fillRect(0,0,width,height);
  function stroke(points,color,lineWidth=1,dash=[]) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for(const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle=color;
    ctx.lineWidth=lineWidth;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for(let i=-100;i<=200;i+=20) {
    stroke([project(i,-140,106),project(i,240,106)],'#91bab416');
    stroke([project(-130,i,106),project(250,i,106)],'#91bab416');
  }
  function face(texture, a, b, c, crop=1, shade=0) {
    ctx.save();
    ctx.transform(b[0]-a[0],b[1]-a[1],c[0]-a[0],c[1]-a[1],a[0],a[1]);
    ctx.drawImage(texture,0,0,texture.width*crop,texture.height,0,0,1,1);
    if(shade) {
      ctx.fillStyle='rgba(10,30,35,'+shade+')';
      ctx.fillRect(0,0,1,1);
    }
    ctx.restore();
    const opposite=[c[0]+b[0]-a[0],c[1]+b[1]-a[1]];
    stroke([a,b,opposite,c,a],'#c3d5be69');
  }
  const side=cos>=0?100:0;
  face(side===100?textures.right.canvas:textures.left.canvas,project(0,side,0),project(span,side,0),project(0,side,100),1,.2);
  face(textures.section.canvas,project(span,0,0),project(span,100,0),project(span,0,100));
  face(textures.plan,project(0,0,0),project(span,0,0),project(0,100,0),span/100);
  const a=project(span,0,0),b=project(span,100,0);
  stroke([a,b],'#fcf3d5',1.4,[4,3]);
  ctx.textAlign='center';
  ctx.font='700 12px Segoe UI, system-ui';
  ctx.fillStyle='#fff5db';
  ctx.fillText('А',a[0],a[1]-7);
  ctx.fillText('А′',b[0],b[1]-7);
}
