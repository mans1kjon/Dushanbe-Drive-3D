export function initMiniMap(traffic, getCarState) {
  const root=document.querySelector('#miniMap');
  const canvas=document.querySelector('#miniMapCanvas');
  if(!root||!canvas) return { update(){} };
  const ctx=canvas.getContext('2d');
  const resize=()=>{
    const rect=canvas.getBoundingClientRect(), dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.max(1,Math.round(rect.width*dpr));
    canvas.height=Math.max(1,Math.round(rect.height*dpr));
    ctx.setTransform(dpr,0,0,dpr,0,0);
  };
  resize();
  addEventListener('resize',resize);
  return {
    update() {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      ctx.clearRect(0,0,w,h);
      ctx.fillStyle='rgba(7,16,25,.82)';
      ctx.fillRect(0,0,w,h);
      const cx=w/2,cy=h*.55,scale=Math.min(w/22,h/34);
      // Main road and lane markings.
      ctx.lineCap='round';
      ctx.strokeStyle='#69747a';ctx.lineWidth=13;
      ctx.beginPath();ctx.moveTo(cx,0);ctx.lineTo(cx,h);ctx.stroke();
      ctx.strokeStyle='#e8d9a8';ctx.lineWidth=1.2;ctx.setLineDash([7,6]);
      ctx.beginPath();ctx.moveTo(cx,0);ctx.lineTo(cx,h);ctx.stroke();ctx.setLineDash([]);
      const state=getCarState();
      for(const vehicle of traffic){
        const dz=vehicle.position.z-state.z,dx=vehicle.position.x-state.x;
        const px=cx+dx*scale,py=cy+dz*scale;
        if(py>-8&&py<h+8){
          ctx.fillStyle='#e2a34e';ctx.fillRect(px-3,py-5,6,10);
        }
      }
      ctx.save();ctx.translate(cx,cy);ctx.rotate(-state.heading);
      ctx.fillStyle='#78e3a2';ctx.strokeStyle='#eafff2';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,7);ctx.lineTo(0,4);ctx.lineTo(-6,7);ctx.closePath();
      ctx.fill();ctx.stroke();ctx.restore();
      ctx.fillStyle='#fff';ctx.font='700 9px Arial';ctx.fillText('N',w-14,13);
    }
  };
}
