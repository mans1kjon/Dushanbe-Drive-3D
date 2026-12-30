export function initMiniMap(traffic, getCarState, roads = []) {
  const root = document.querySelector('#miniMap');
  const canvas = document.querySelector('#miniMapCanvas');
  if (!root || !canvas) return { update() {} };
  const ctx = canvas.getContext('2d');
  const resize = () => {
    const rect = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);
  return {
    update() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(7,16,25,.88)';
      ctx.fillRect(0, 0, w, h);
      const state = getCarState();
      const cx = w / 2, cy = h / 2;
      // Player-centred, heading-up map. The city roads are projected from
      // the same OSM geometry used by the 3D road and collision systems.
      const scale = Math.min(w, h) / 620;
      const project = (x, z) => {
        const dx = x - state.x, dz = z - state.z;
        return [
          cx + (dx * Math.cos(state.heading) + dz * Math.sin(state.heading)) * scale,
          cy + (-dx * Math.sin(state.heading) + dz * Math.cos(state.heading)) * scale
        ];
      };
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const road of roads) {
        if (!road?.p || road.p.length < 2) continue;
        ctx.beginPath();
        road.p.forEach(([x, z], index) => {
          const [px, py] = project(x, z);
          if (index) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        });
        ctx.strokeStyle = road.w >= 12 ? '#a7b2b9' : '#64727a';
        ctx.lineWidth = Math.max(1.2, Math.min(5, (road.w || 5) * scale * .7));
        ctx.stroke();
        if (road.w >= 12) {
          ctx.strokeStyle = 'rgba(241,218,160,.58)';
          ctx.lineWidth = .65;
          ctx.setLineDash([4, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      for (const vehicle of traffic) {
        if (vehicle.visible === false) continue;
        const position = vehicle.position;
        const [px, py] = project(position.x, position.z);
        if (px < -8 || px > w + 8 || py < -8 || py > h + 8) continue;
        ctx.fillStyle = vehicle.isBus ? '#55b8e8' : '#e2a34e';
        const markerWidth = vehicle.isBus ? 5.6 : 4.4;
        const markerHeight = vehicle.isBus ? 9.2 : 7.6;
        ctx.fillRect(px - markerWidth / 2, py - markerHeight / 2, markerWidth, markerHeight);
      }
      ctx.restore();
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = '#78e3a2';
      ctx.strokeStyle = '#eafff2';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5, 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#fff';
      ctx.font = '700 9px Arial';
      ctx.fillText('N', w - 14, 13);
    }
  };
}
