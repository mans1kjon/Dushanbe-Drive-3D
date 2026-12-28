import * as THREE from 'three';
import './dash.css';

export function initDash({ car, setSteer, setGear, getState, toast }) {
  const root = document.querySelector('#app');
  if (!root) return { update() {} };

  root.insertAdjacentHTML('beforeend', `
    <div class="gauge"><b id="gaugeSpeed">0</b><small>KM/H</small></div>
    <div class="signals">
      <button id="sigL" aria-label="Левый поворотник">◀</button>
      <button id="hazard" aria-label="Аварийная сигнализация">!</button>
      <button id="horn" aria-label="Звуковой сигнал">HORN</button>
      <button id="sigR" aria-label="Правый поворотник">▶</button>
    </div>
    <div class="gears" aria-label="Передача">
      <button data-gear="P">P</button><button data-gear="R">R</button>
      <button data-gear="N">N</button><button data-gear="D" class="on">D</button>
    </div>
    <div id="wheel" aria-label="Рулевое колесо">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42"/><path d="M12 39 Q50 8 88 39 M50 50 L50 90 M18 42 L36 58 M82 42 L64 58"/>
        <circle class="hub" cx="50" cy="50" r="12"/>
      </svg>
    </div>`);

  let gear = 'D', signal = 0, hazard = false, turned = false;
  const indicators = [];
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0xffa51c, emissive: 0x000000, emissiveIntensity: 2
  });
  for (const x of [-0.96, 0.96]) {
    for (const z of [-2.24, 2.24]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.13, 0.07), indicatorMat.clone());
      lamp.position.set(x, z < 0 ? 0.96 : 0.91, z);
      car.add(lamp);
      indicators.push({ lamp, side: x < 0 ? -1 : 1 });
    }
  }

  const signalButton = document.querySelector('#sigL');
  const rightButton = document.querySelector('#sigR');
  const hazardButton = document.querySelector('#hazard');
  function renderSignals() {
    signalButton.classList.toggle('on', signal === -1 && !hazard);
    rightButton.classList.toggle('on', signal === 1 && !hazard);
    hazardButton.classList.toggle('on', hazard);
  }
  // A completed steering turn cancels the active directional signal on release.
  function setSignal(value) {
    signal = signal === value ? 0 : value;
    turned = false;
    hazard = false;
    renderSignals();
  }
  signalButton.addEventListener('click', () => setSignal(-1));
  rightButton.addEventListener('click', () => setSignal(1));
  hazardButton.addEventListener('click', () => { hazard = !hazard; signal = 0; renderSignals(); });

  const gearButtons = [...root.querySelectorAll('.gears button')];
  function chooseGear(next) {
    if (next === gear) return;
    if (next !== 'N' && getState().speed > 0.03) {
      toast('Сначала остановитесь');
      return;
    }
    gear = next;
    setGear(next);
    gearButtons.forEach(button => button.classList.toggle('on', button.dataset.gear === gear));
    toast(({P:'Парковка',R:'Задний ход',N:'Нейтральная передача',D:'Движение вперёд'})[gear]);
  }
  gearButtons.forEach(button => button.addEventListener('click', () => chooseGear(button.dataset.gear)));

  const wheel = document.querySelector('#wheel');
  let dragging = false, pointerId = null, steerValue = 0;
  function steerFromPointer(event) {
    const rect = wheel.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    steerValue = THREE.MathUtils.clamp(dx / (rect.width * 0.48), -1, 1);
    setSteer(steerValue);
    if (steerValue * signal > 0.5) turned = true;
    wheel.querySelector('svg').style.transform = `rotate(${steerValue * 120}deg)`;
  }
  wheel.addEventListener('pointerdown', event => {
    event.preventDefault(); dragging = true; pointerId = event.pointerId;
    wheel.setPointerCapture(pointerId); steerFromPointer(event);
  });
  wheel.addEventListener('pointermove', event => { if (dragging && event.pointerId === pointerId) steerFromPointer(event); });
  function releaseWheel() {
    dragging = false; pointerId = null; steerValue = 0; setSteer(0);
    wheel.querySelector('svg').style.transform = 'rotate(0deg)';
    if (turned) { signal = 0; turned = false; renderSignals(); }
  }
  wheel.addEventListener('pointerup', releaseWheel);
  wheel.addEventListener('pointercancel', releaseWheel);
  wheel.addEventListener('lostpointercapture', releaseWheel);

  let audio = null, oscillators = [];
  function startHorn() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!audio) audio = new Audio();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
      if (oscillators.length) return;
      for (const frequency of [440, 554.37]) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = frequency;
        gain.gain.value = 0.035;
        oscillator.connect(gain); gain.connect(audio.destination);
        oscillator.start();
        oscillators.push(oscillator);
      }
    } catch (error) { console.warn('Horn audio unavailable', error); }
  }
  function stopHorn() {
    for (const oscillator of oscillators) {
      try { oscillator.stop(); } catch {}
    }
    oscillators = [];
  }
  const horn = document.querySelector('#horn');
  horn.addEventListener('pointerdown', event => { event.preventDefault(); startHorn(); horn.classList.add('on'); });
  ['pointerup','pointercancel','pointerleave'].forEach(type => horn.addEventListener(type, () => {
    stopHorn(); horn.classList.remove('on');
  }));

  document.querySelector('.utility').insertAdjacentHTML('beforeend', '<button id="arrowsBtn">СТРЕЛКИ</button>');
  const arrowsButton = document.querySelector('#arrowsBtn');
  arrowsButton.addEventListener('click', () => {
    releaseWheel();
    arrowsButton.textContent = root.classList.toggle('arrows') ? 'РУЛЬ' : 'СТРЕЛКИ';
  });

  return {
    setGear(next) { chooseGear(next); },
    reset() {
      gear = 'D';
      gearButtons.forEach(button => button.classList.toggle('on', button.dataset.gear === gear));
      signal = 0; hazard = false; turned = false; renderSignals();
      releaseWheel();
    },
    update(time) {
      const state = getState();
      document.querySelector('#gaugeSpeed').textContent = String(Math.round(state.speed * 190));
      const blink = Math.floor(time / 430) % 2 === 0;
      const leftOn = hazard || signal === -1;
      const rightOn = hazard || signal === 1;
      for (const item of indicators) {
        const on = (item.side < 0 ? leftOn : rightOn) && blink;
        item.lamp.visible = on;
        item.lamp.material.emissive.setHex(on ? 0xff8a00 : 0x000000);
        item.lamp.material.color.setHex(on ? 0xffb12b : 0x4a3518);
      }
    }
  };
}
