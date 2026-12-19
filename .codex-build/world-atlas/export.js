function downloadFile(blob,filename) {
  const address=URL.createObjectURL(blob);
  const anchor=document.createElement('a');
  anchor.href=address;
  anchor.download=filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(address),1000);
}

function downloadJSON(value,filename) {
  const blob=new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json;charset=utf-8'});
  downloadFile(blob,filename);
}

function announce(message) {
  document.querySelector('#atlas-status').textContent=message;
}

function snapshotLines(ctx,text,maxWidth) {
  const lines=[];
  let line='';
  for(const word of text.split(/\s+/)) {
    const next=line?line+' '+word:word;
    if(!line||ctx.measureText(next).width<=maxWidth) line=next;
    else {
      lines.push(line);
      line=word;
    }
  }
  if(line) lines.push(line);
  return lines;
}

function downloadSnapshot({title,subtitle,notes,legend=[],draw,filename}) {
  const image=document.createElement('canvas');
  const logicalWidth=980,pad=30,sceneWidth=logicalWidth-2*pad,sceneHeight=438,sceneTop=121;
  const sceneEnd=sceneTop+sceneHeight;
  const density=1.5;
  const ctx=image.getContext('2d');
  if(!ctx) return;
  const style='17px "Segoe UI", sans-serif';
  ctx.font=style;
  const noteLines=notes.flatMap(line=>snapshotLines(ctx,line,sceneWidth));
  let x=pad,y=sceneEnd+18;
  const swatches=legend.map(sample=>{
    const width=ctx.measureText(sample.label).width+47;
    if(x>pad&&x+width-23>logicalWidth-pad) {
      x=pad;
      y+=24;
    }
    const swatch={...sample,x,y};
    x+=width;
    return swatch;
  });
  const noteTop=legend.length?y+45:sceneEnd+37;
  const logicalHeight=noteTop+noteLines.length*23+18;
  image.width=Math.round(logicalWidth*density);
  image.height=Math.round(logicalHeight*density);
  ctx.scale(density,density);
  ctx.fillStyle='#fffdf4';
  ctx.fillRect(0,0,logicalWidth,logicalHeight);
  ctx.fillStyle='#103a33';
  ctx.fillRect(0,0,logicalWidth,105);
  ctx.fillStyle='#fff8e7';
  ctx.font='40px Georgia, serif';
  ctx.fillText(title,pad,48,sceneWidth);
  ctx.fillStyle='#d7e9de';
  ctx.font='18px "Segoe UI", sans-serif';
  ctx.fillText(subtitle,pad,78,sceneWidth);

  ctx.save();
  ctx.translate(pad,sceneTop);
  ctx.beginPath();
  ctx.roundRect(0,0,sceneWidth,sceneHeight,10);
  ctx.clip();
  ctx.fillStyle='#edf3e8';
  ctx.fillRect(0,0,sceneWidth,sceneHeight);
  draw(ctx,sceneWidth,sceneHeight);
  ctx.restore();

  ctx.font=style;
  for(const {color,label,x,y} of swatches) {
    ctx.fillStyle=color;
    ctx.fillRect(x,y,15,15);
    ctx.strokeStyle='#476352';
    ctx.strokeRect(x+.5,y+.5,14,14);
    ctx.fillStyle='#223d33';
    ctx.fillText(label,x+22,y+13);
  }
  ctx.fillStyle='#354e42';
  for(const [index,line] of noteLines.entries()) ctx.fillText(line,pad,noteTop+index*23,sceneWidth);
  image.toBlob(blob=>{
    if(blob) downloadFile(blob,filename);
    else announce('Снимок не удалось сохранить.');
  },'image/png');
}
