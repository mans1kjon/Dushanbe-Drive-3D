import * as THREE from 'three';
import './dash.css';

export function initDash({ car, setSteer, setGear, getState, toast }) {
  const root = document.querySelector('#app');
  if (!root) return { update() {} };

  root.insertAdjacentHTML('beforeend', `
    <section class="dash-panel" aria-label="Панель управления">
      <div class="dash-gauge"><strong id="gaugeSpeed">0</strong><span>KM/H</span></div>
      <div class="dash-signals">
        <button id="sigL" aria-label="Левый поворотник">◀</button>
        <button id="hazard" aria-label="Аварийная сигнализация">!</button>
        <button id="sigR" aria-label="Правый поворотник">▶</button>
      </div>
      <div class="dash-gear" aria-label="Передача">
        <button data-gear="P">P</button><button data-gear="R">R</button>
        <button data-gear="N">N</button><button data-gear="D" class="active">D</button>
      </div>
      <div class="dash-wheel-wrap"><div id="dashWheel" class="dash-wheel"><span>✣</span></div><small>РУЛЬ</small></div>
      <button id="horn" class="dash-horn">СИГНАЛ</button>
    </section>`);

  let gear = 'D', signal = 0, hazard = false, blink = true, blinkAt = 0;
  const indicators = [];
  const indicatorMat = new THREE.MeshStandardMaterial({
    color: 0xffa51c, emissive: 0x000000, emissiveIntensity: 2
  });
  for (const x of [-0.72, 0.72]) {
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
    signalButton.classList.toggle('active', signal === -1 && !hazard);
    rightButton.classList.toggle('active', signal === 1 && !hazard);
    hazardButton.classList.toggle('active', hazard);
  }
  function setSignal(value) {
    signal = signal === value ? 0 : value;
    hazard = false;
    renderSignals();
  }
  signalButton.addEventListener('click', () => setSignal(-1));
  rightButton.addEventListener('click', () => setSignal(1));
  hazardButton.addEventListener('click', () => { hazard = !hazard; signal = 0; renderSignals(); });

  const gearButtons = [...root.querySelectorAll('.dash-gear button')];
  function chooseGear(next) {
    if (next === gear) return;
    gear = next;
    setGear(next);
    gearButtons.forEach(button => button.classList.toggle('active', button.dataset.gear === gear));
    toast(({P:'Парковка',R:'Задний ход',N:'Нейтральная передача',D:'Движение вперёд'})[gear]);
  }
  gearButtons.forEach(button => button.addEventListener('click', () => chooseGear(button.dataset.gear)));

  const wheel = document.querySelector('#dashWheel');
  let dragging = false, pointerId = null, steerValue = 0;
  function steerFromPointer(event) {
    const rect = wheel.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    steerValue = THREE.MathUtils.clamp(dx / (rect.width * 0.48), -1, 1);
    setSteer(steerValue);
    wheel.style.transform = `rotate(${steerValue * 120}deg)`;
  }
  wheel.addEventListener('pointerdown', event => {
    event.preventDefault(); dragging = true; pointerId = event.pointerId;
    wheel.setPointerCapture(pointerId); steerFromPointer(event);
  });
  wheel.addEventListener('pointermove', event => { if (dragging && event.pointerId === pointerId) steerFromPointer(event); });
  function releaseWheel() {
    dragging = false; pointerId = null; steerValue = 0; setSteer(0);
    wheel.style.transform = 'rotate(0deg)';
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
  horn.addEventListener('pointerdown', event => { event.preventDefault(); startHorn(); horn.classList.add('active'); });
  ['pointerup','pointercancel','pointerleave'].forEach(type => horn.addEventListener(type, () => {
    stopHorn(); horn.classList.remove('active');
  }));

  return {
    setGear(next) { chooseGear(next); },
    update(time) {
      const state = getState();
      document.querySelector('#gaugeSpeed').textContent = String(Math.round(state.speed * 190));
      blinkAt += 16;
      if (blinkAt >= 430) { blinkAt = 0; blink = !blink; }
      const leftOn = hazard || signal === -1;
      const rightOn = hazard || signal === 1;
      for (const item of indicators) {
        const on = (item.side < 0 ? leftOn : rightOn) && blink;
        item.lamp.material.emissive.setHex(on ? 0xff8a00 : 0x000000);
        item.lamp.material.color.setHex(on ? 0xffb12b : 0x4a3518);
      }
      if (state.turnComplete && signal && !hazard) { signal = 0; renderSignals(); }
    }
  };
}
