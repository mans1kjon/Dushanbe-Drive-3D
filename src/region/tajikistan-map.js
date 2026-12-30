export function openTajikistanMap(data, onClose = () => {}) {
  const previous = document.querySelector('#tajikistanMapOverlay');
  if (previous) previous.remove();
  const overlay = document.createElement('section');
  overlay.id = 'tajikistanMapOverlay';
  overlay.className = 'country-map-overlay';
  overlay.innerHTML = `
    <div class="country-map-panel">
      <header class="country-map-header">
        <div><strong>ТАДЖИКИСТАН</strong><small>НАЦИОНАЛЬНАЯ КАРТА ДОРОГ И НАСЕЛЁННЫХ ПУНКТОВ</small></div>
        <button type="button" class="country-map-close" aria-label="Закрыть карту">×</button>
      </header>
      <div class="country-map-canvas-wrap"><canvas class="country-map-canvas" aria-label="Карта Таджикистана. Масштабирование колесом или щипком, перемещение перетаскиванием"></canvas><div class="country-map-zoom"><button type="button" class="country-map-zoom-out" aria-label="Уменьшить масштаб">−</button><button type="button" class="country-map-zoom-in" aria-label="Увеличить масштаб">+</button><button type="button" class="country-map-reset" aria-label="Сбросить масштаб">↺</button></div></div>
      <footer class="country-map-footer">
        <span><i class="map-dot city"></i> Города и районные центры</span>
        <span><i class="map-line primary"></i> Основные дороги</span>
        <span><i class="map-line local"></i> Местные дороги</span>
        <span><i class="map-line admin"></i> Границы областей и районов</span>
        <small class="country-map-stats">${Number(data.roadCount || 0).toLocaleString('ru-RU')} дорог · ${Number(data.placeCount || 0).toLocaleString('ru-RU')} населённых пунктов · ${Number(data.adminAreaCount || 0)} границ</small>
        <small>© OpenStreetMap contributors · ODbL 1.0</small>
      </footer>
    </div>`;
  overlay.dataset.roadCount = String(data.roadCount);
  overlay.dataset.placeCount = String(data.placeCount);
  overlay.dataset.boundaryRings = String(data.boundary.length);
  overlay.dataset.adminAreaCount = String(data.adminAreaCount ?? data.adminAreas?.length ?? 0);
  document.body.append(overlay);
  const close = () => {
    window.removeEventListener('resize', draw);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerUp);
    overlay.remove();
    onClose();
  };
  overlay.querySelector('.country-map-close').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  let zoom = 1, offsetX = 0, offsetY = 0;
  let pointer = null;
  const pointers = new Map();
  let pinchStart = null;
  const bounds = data.bounds;
  const middleLatitude = (bounds.south + bounds.north) * .5 * Math.PI / 180;
  const longitudeScale = Math.cos(middleLatitude);
  const project = (lat, lon, scale, left, top) => [
    left + (lon - bounds.west) * longitudeScale * scale,
    top + (bounds.north - lat) * scale
  ];
  function draw() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const width = rect.width, height = rect.height, pad = 28;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#0b1620';
    ctx.fillRect(0, 0, width, height);
    const geoWidth = (bounds.east - bounds.west) * longitudeScale;
    const geoHeight = bounds.north - bounds.south;
    const scale = Math.min((width - pad * 2) / geoWidth, (height - pad * 2) / geoHeight);
    const viewScale = scale * zoom;
    const drawnWidth = geoWidth * viewScale, drawnHeight = geoHeight * viewScale;
    const left = (width - drawnWidth) * .5 + offsetX, top = (height - drawnHeight) * .5 + offsetY;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const ring of data.boundary) {
      if (!ring || ring.length < 3) continue;
      ctx.beginPath();
      ring.forEach(([lat, lon], index) => {
        const [x, y] = project(lat, lon, viewScale, left, top);
        if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = '#172b32';
      ctx.fill();
      ctx.strokeStyle = '#7b9c8e';
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
    // Administrative oblast and district outlines provide geographic context
    // without pretending the country overview is a fully drivable 3D world.
    for (const area of data.adminAreas || []) {
      if (!area.boundary || area.boundary.length < 3) continue;
      ctx.beginPath();
      area.boundary.forEach(([lat, lon], index) => {
        const [x, y] = project(lat, lon, viewScale, left, top);
        if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = area.adminLevel === '4'
        ? 'rgba(224,190,130,.82)' : 'rgba(135,165,168,.36)';
      ctx.lineWidth = area.adminLevel === '4' ? 1.05 : .48;
      ctx.setLineDash(area.adminLevel === '6' ? [3, 3] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = '600 9px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const oblastLabels = new Map();
    for (const area of (data.adminAreas || []).filter(item => item.adminLevel === '4' && item.name)) {
      const ring = area.boundary;
      let signedArea = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        signedArea += a[1] * b[0] - b[1] * a[0];
      }
      const size = Math.abs(signedArea) * Math.cos(
        ring.reduce((sum, point) => sum + point[0], 0) / ring.length * Math.PI / 180
      );
      if (!oblastLabels.has(area.name) || size > oblastLabels.get(area.name).size) {
        oblastLabels.set(area.name, { area, size });
      }
    }
    for (const { area } of oblastLabels.values()) {
      const ring = area.boundary;
      const lat = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
      const lon = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
      const [x, y] = project(lat, lon, viewScale, left, top);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5,12,17,.88)';
      ctx.strokeText(area.name, x, y);
      ctx.fillStyle = '#e6d0a7';
      ctx.fillText(area.name, x, y);
    }
    const roadStyle = {
      trunk: ['#e8b85f', 1.55],
      primary: ['#d99b50', 1.35],
      secondary: ['#8da9b0', .85],
      tertiary: ['#526f7b', .55]
    };
    for (const [highway, style] of Object.entries(roadStyle)) {
      ctx.beginPath();
      for (const road of data.roads) {
        if (road.highway !== highway || !road.p || road.p.length < 2) continue;
        road.p.forEach(([lat, lon], index) => {
          const [x, y] = project(lat, lon, viewScale, left, top);
          if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        });
      }
      ctx.strokeStyle = style[0];
      ctx.lineWidth = style[1];
      ctx.stroke();
    }
    const labels = data.places
      .filter(place => place.place === 'city' || place.place === 'town')
      .sort((a, b) => (b.population || 0) - (a.population || 0));
    for (const place of data.places) {
      const [x, y] = project(place.lat, place.lon, viewScale, left, top);
      if (place.place === 'village') {
        ctx.fillStyle = 'rgba(185,202,194,.68)';
        ctx.beginPath(); ctx.arc(x, y, .8, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = place.place === 'city' ? '#f5d28b' : '#c5d4d0';
        ctx.beginPath(); ctx.arc(x, y, place.place === 'city' ? 3 : 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.font = '600 10px Arial';
    ctx.textBaseline = 'middle';
    for (const place of labels.slice(0, 32)) {
      if (!place.name) continue;
      const [x, y] = project(place.lat, place.lon, viewScale, left, top);
      ctx.fillStyle = 'rgba(4,10,15,.85)';
      ctx.fillText(place.name, x + 5.5, y - 1.5);
      ctx.fillStyle = place.place === 'city' ? '#f8dfac' : '#d9e2df';
      ctx.fillText(place.name, x + 5, y - 2);
    }
    const dushanbe = data.places.find(place => /душанбе|dushanbe/i.test(place.name || ''));
    if (dushanbe) {
      const [x, y] = project(dushanbe.lat, dushanbe.lon, viewScale, left, top);
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#f4b95f'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  const clampZoom = value => Math.max(1, Math.min(8, value));
  const setZoom = (next, anchorX, anchorY) => {
    const rect = canvas.getBoundingClientRect();
    const cx = anchorX ?? rect.width * .5, cy = anchorY ?? rect.height * .5;
    const previous = zoom;
    zoom = clampZoom(next);
    const ratio = zoom / previous;
    offsetX = cx - (cx - offsetX) * ratio;
    offsetY = cy - (cy - offsetY) * ratio;
    draw();
  };
  const onWheel = event => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    setZoom(zoom * (event.deltaY < 0 ? 1.18 : 1 / 1.18), event.clientX - rect.left, event.clientY - rect.top);
  };
  const onPointerDown = event => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {x:event.clientX,y:event.clientY});
    if (pointers.size === 1) pointer = {x:event.clientX,y:event.clientY};
    if (pointers.size === 2) {
      const pair=[...pointers.values()];
      pinchStart={distance:Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y),zoom};
    }
  };
  const onPointerMove = event => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if (pointers.size === 2 && pinchStart) {
      const pair=[...pointers.values()];
      const distance=Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y);
      const rect=canvas.getBoundingClientRect();
      setZoom(pinchStart.zoom*distance/Math.max(1,pinchStart.distance), (pair[0].x+pair[1].x)*.5-rect.left, (pair[0].y+pair[1].y)*.5-rect.top);
    } else if (pointers.size === 1 && pointer) {
      offsetX += event.clientX-pointer.x; offsetY += event.clientY-pointer.y;
      pointer={x:event.clientX,y:event.clientY}; draw();
    }
  };
  const onPointerUp = event => {
    pointers.delete(event.pointerId);
    pointer=pointers.size===1?[...pointers.values()][0]:null;
    pinchStart=null;
  };
  canvas.addEventListener('wheel',onWheel,{passive:false});
  canvas.addEventListener('pointerdown',onPointerDown);
  canvas.addEventListener('pointermove',onPointerMove);
  canvas.addEventListener('pointerup',onPointerUp);
  canvas.addEventListener('pointercancel',onPointerUp);
  overlay.querySelector('.country-map-zoom-out').addEventListener('click',()=>setZoom(zoom/1.35));
  overlay.querySelector('.country-map-zoom-in').addEventListener('click',()=>setZoom(zoom*1.35));
  overlay.querySelector('.country-map-reset').addEventListener('click',()=>{zoom=1;offsetX=0;offsetY=0;draw();});
  draw();
  window.addEventListener('resize', draw);
  return close;
}
