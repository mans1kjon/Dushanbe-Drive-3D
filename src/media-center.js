export function initMediaCenter({ toast }) {
  const root = document.createElement('section');
  root.id = 'mediaCenter';
  root.innerHTML = `
    <div class="media-shell">
      <aside class="media-sidebar">
        <div class="media-brand">DD <small>MEDIA</small></div>
        <button class="media-tab active" data-tab="map">▦<span>Карта</span></button>
        <button class="media-tab" data-tab="music">♫<span>Музыка</span></button>
        <button class="media-tab" data-tab="youtube">▶<span>YouTube</span></button>
        <button class="media-tab" data-tab="phone">▣<span>Телефон</span></button>
      </aside>
      <main class="media-main">
        <header class="media-header"><div><b id="mediaClock">10:48</b><small> · DUSHANBE DRIVE</small></div><button id="mediaClose" aria-label="Закрыть">×</button></header>
        <section class="media-page active" data-page="map">
          <div class="media-page-title">▦  Навигация</div>
          <div class="map-layout"><div class="map-art"><div class="map-road road-a"></div><div class="map-road road-b"></div><div class="map-road road-c"></div><div class="map-pin">➤</div><span class="map-label label-a">МАХТУМКУЛИ</span><span class="map-label label-b">ДУШАНБЕ</span></div><div class="map-info"><b>Свободная поездка</b><span>Душанбе, Таджикистан</span><div>Маршрут не задан</div><button id="mapResume">ВЕРНУТЬСЯ К ЕЗДЕ</button></div></div>
        </section>
        <section class="media-page" data-page="music">
          <div class="media-page-title">♫  Музыка</div>
          <div class="media-card music-card"><div class="album-art">♫</div><h3>Музыкальный плеер</h3><p>Добавь прямую ссылку на аудиофайл, чтобы слушать музыку во время поездки.</p><input id="audioUrl" type="url" placeholder="https://.../music.mp3"><audio id="carAudio" controls></audio><button id="loadAudio">ЗАГРУЗИТЬ АУДИО</button></div>
        </section>
        <section class="media-page" data-page="youtube">
          <div class="media-page-title youtube-title">▶  YouTube <form id="ytSearch"><input id="ytQuery" placeholder="Поиск видео на YouTube"><button>⌕</button></form></div>
          <div class="youtube-frame"><iframe id="ytFrame" title="YouTube" src="https://www.youtube-nocookie.com/embed/videoseries?list=PL4fGSI1pDJn4tY9D9sGx7Jwz8pQ1m6F8A" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>
          <p class="media-note">Воспроизведение зависит от доступности YouTube и разрешений браузера.</p>
        </section>
        <section class="media-page" data-page="phone">
          <div class="media-page-title">▣  Телефон</div>
          <div class="phone-grid"><button data-phone="Контакты">◉<span>Контакты</span></button><button data-phone="Звонки">☎<span>Звонки</span></button><button data-phone="Сообщения">✉<span>Сообщения</span></button><button data-phone="Настройки">⚙<span>Настройки</span></button></div><p class="media-note">Это интерфейс телефона внутри симулятора. Реальные звонки и сообщения не подключены.</p></section>
      </main>
    </div>`;
  document.body.appendChild(root);
  const tabs=[...root.querySelectorAll('.media-tab')], pages=[...root.querySelectorAll('.media-page')];
  function show(name){tabs.forEach(t=>t.classList.toggle('active',t.dataset.tab===name));pages.forEach(p=>p.classList.toggle('active',p.dataset.page===name));}
  tabs.forEach(t=>t.addEventListener('click',()=>show(t.dataset.tab)));
  const close=()=>{root.classList.remove('open');};
  root.querySelector('#mediaClose').onclick=close;
  root.querySelector('#mapResume').onclick=close;
  root.addEventListener('click',e=>{if(e.target===root)close();});
  root.querySelector('#loadAudio').onclick=()=>{
    const url=root.querySelector('#audioUrl').value.trim(), audio=root.querySelector('#carAudio');
    if(!url){toast('Вставь прямую ссылку на MP3 или аудиофайл');return;}
    audio.src=url;audio.play().catch(()=>toast('Браузер не разрешил запуск аудио'));
  };
  root.querySelector('#ytSearch').onsubmit=e=>{
    e.preventDefault();const q=root.querySelector('#ytQuery').value.trim();
    if(!q)return;
    root.querySelector('#ytFrame').src='https://www.youtube-nocookie.com/embed?listType=search&list='+encodeURIComponent(q);
  };
  root.querySelectorAll('[data-phone]').forEach(b=>b.onclick=()=>toast(b.dataset.phone+': демо-режим'));
  function updateClock(){root.querySelector('#mediaClock').textContent=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}).format(new Date());}
  updateClock();setInterval(updateClock,30000);
  return {open(tab='map'){show(tab);root.classList.add('open');},close,isOpen(){return root.classList.contains('open');}};
}
