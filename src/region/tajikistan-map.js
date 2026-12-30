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
      <div class="country-map-canvas-wrap"><canvas class="country-map-canvas" aria-label="Карта Таджикистана"></canvas></div>
      <footer class="country-map-footer">
        <span><i class="map-dot city"></i> Города и районные центры</span>
        <span><i class="map-line primary"></i> Основные дороги</span>
        <span><i class="map-line local"></i> Местные дороги</span>
        <small>© OpenStreetMap contributors · ODbL 1.0</small>
      </footer>
    </div>`;
  overlay.dataset.roadCount = String(data.roadCount);
  overlay.dataset.placeCount = String(data.placeCount);
  overlay.dataset.boundaryRings = String(data.boundary.length);
  document.body.append(overlay);
  const close = () => {
    window.removeEventListener('resize', draw);
    overlay.remove();
    onClose();
  };
  overlay.querySelector('.country-map-close').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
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
    const drawnWidth = geoWidth * scale, drawnHeight = geoHeight * scale;
    const left = (width - drawnWidth) * .5, top = (height - drawnHeight) * .5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const ring of data.boundary) {
      if (!ring || ring.length < 3) continue;
      ctx.beginPath();
      ring.forEach(([lat, lon], index) => {
        const [x, y] = project(lat, lon, scale, left, top);
        if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fillStyle = '#172b32';
      ctx.fill();
      ctx.strokeStyle = '#7b9c8e';
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }
    const roadStyle = {
      trunk: ['#e8b85f', 1.55],
      primary: ['#d99b50', 1.35],
      secondary: ['#8da9b0', .85],
      tertiary: ['#526f7b', .55]
    };
    for (const road of data.roads) {
      const style = roadStyle[road.highway];
      if (!style || !road.p || road.p.length < 2) continue;
      ctx.beginPath();
      road.p.forEach(([lat, lon], index) => {
        const [x, y] = project(lat, lon, scale, left, top);
        if (index) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.strokeStyle = style[0];
      ctx.lineWidth = style[1];
      ctx.stroke();
    }
    const labels = data.places
      .filter(place => place.place === 'city' || place.place === 'town')
      .sort((a, b) => (b.population || 0) - (a.population || 0));
    for (const place of data.places) {
      const [x, y] = project(place.lat, place.lon, scale, left, top);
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
      const [x, y] = project(place.lat, place.lon, scale, left, top);
      ctx.fillStyle = 'rgba(4,10,15,.85)';
      ctx.fillText(place.name, x + 5.5, y - 1.5);
      ctx.fillStyle = place.place === 'city' ? '#f8dfac' : '#d9e2df';
      ctx.fillText(place.name, x + 5, y - 2);
    }
    const dushanbe = data.places.find(place => /душанбе|dushanbe/i.test(place.name || ''));
    if (dushanbe) {
      const [x, y] = project(dushanbe.lat, dushanbe.lon, scale, left, top);
      ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#f4b95f'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  draw();
  window.addEventListener('resize', draw);
  return close;
}
