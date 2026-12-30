import { mkdirSync, readFileSync } from 'node:fs';
import { preview } from 'vite';
import { chromium } from 'playwright';

const buildingSupplement = JSON.parse(readFileSync(new URL('../src/buildings/osm-building-supplement.json', import.meta.url), 'utf8'));
const nationalAtlas = JSON.parse(readFileSync(new URL('../src/region/tajikistan-overview.json', import.meta.url), 'utf8'));
if ((buildingSupplement.buildings?.length || 0) < 3000) {
  throw new Error('3D city building supplement is incomplete: ' + (buildingSupplement.buildings?.length || 0));
}
if ((nationalAtlas.roads?.length || 0) < 8000 || (nationalAtlas.places?.length || 0) < 2000 ||
    (nationalAtlas.adminAreas?.length || 0) < 5) {
  throw new Error('National Tajikistan atlas dataset is incomplete: ' + JSON.stringify({
    roads: nationalAtlas.roads?.length || 0,
    places: nationalAtlas.places?.length || 0,
    adminAreas: nationalAtlas.adminAreas?.length || 0
  }));
}
mkdirSync('artifacts', { recursive: true });
const server = await preview({
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  logLevel: 'silent'
});
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  const messages = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  page.on('console', message => {
    messages.push({ type: message.type(), text: message.text() });
    if (message.type() === 'error') errors.push(message.text());
  });

  console.log('SMOKE phase: page loaded');
  await page.goto('http://127.0.0.1:4173', { waitUntil: 'domcontentloaded' });
  try {
    await page.locator('#game canvas').waitFor({ timeout: 30000 });
  } catch (error) {
    throw new Error('Game canvas did not initialize: ' + error.message +
      '\\nPage errors:\\n' + errors.join('\\n') +
      '\\nConsole messages:\\n' + messages.map(message => '[' + message.type + '] ' + message.text).join('\\n'));
  }
  console.log('SMOKE phase: game canvas ready');
  await page.locator('#garageBtn').waitFor({ timeout: 10000 });
  // Static scene batching must not throw on multi-material original vehicle meshes.
  const loadingDeadline = Date.now() + 45000;
  let playerLoaded = false, trafficLoaded = false;
  while (Date.now() < loadingDeadline && (!playerLoaded || !trafficLoaded)) {
    playerLoaded = messages.some(message => message.text.includes('Original sedan installed as player vehicle'));
    trafficLoaded = messages.some(message => message.text.includes('Original traffic fleet loaded'));
    if (!playerLoaded || !trafficLoaded) await page.waitForTimeout(500);
  }
  await page.screenshot({ path: 'artifacts/dushanbe-drive-initial.png' });
  if (!playerLoaded || !trafficLoaded) {
    throw new Error('Original vehicle loading incomplete. playerLoaded=' + playerLoaded +
      ', trafficLoaded=' + trafficLoaded + '\\nConsole messages:\\n' +
      messages.map(message => '[' + message.type + '] ' + message.text).join('\\n') +
      '\\nPage errors:\\n' + errors.join('\\n'));
  }

  console.log('SMOKE phase: original vehicle fleet loaded');
  await page.waitForFunction(() => document.querySelector('#garageBtn')?.dataset.ready === 'true', null, { timeout: 15000 });
  const availableModels = await page.locator('#garageBtn').getAttribute('data-vehicle-types');
  if (availableModels !== 'van,suv,compact,estate,sedan') {
    throw new Error('Original garage fleet is incomplete: ' + availableModels);
  }
  const selectedModels = [];
  const garageButton = page.locator('#garageBtn');
  for (let index = 0; index < 5; index++) {
    await garageButton.evaluate(button => button.click());
    await page.waitForTimeout(350);
    selectedModels.push({
      vehicle: await garageButton.getAttribute('data-selected-vehicle'),
      count: await garageButton.getAttribute('data-selection-count')
    });
  }
  const expectedModels = ['van','suv','compact','estate','sedan'];
  if (expectedModels.some(model => !selectedModels.some(selection => selection.vehicle === model))) {
    throw new Error('Garage did not cycle through all original vehicle models: ' + JSON.stringify(selectedModels));
  }

  console.log('SMOKE phase: garage selection passed');
  await page.locator('#countryMapBtn').click();
  try {
    await page.locator('#tajikistanMapOverlay').waitFor({ timeout: 30000 });
  } catch (error) {
    throw new Error('Tajikistan map overlay did not open: ' + error.message +
      '\\nPage errors:\\n' + errors.join('\\n') +
      '\\nConsole messages:\\n' + messages.map(message => '[' + message.type + '] ' + message.text).join('\\n'));
  }
  const atlasCounts = await page.locator('#tajikistanMapOverlay').evaluate(node => ({
    roads: Number(node.dataset.roadCount),
    places: Number(node.dataset.placeCount),
    boundaryRings: Number(node.dataset.boundaryRings),
    adminAreas: Number(node.dataset.adminAreaCount)
  }));
  if (atlasCounts.roads < 8000 || atlasCounts.places < 2000 ||
      atlasCounts.boundaryRings < 1 || atlasCounts.adminAreas < 5) {
    throw new Error('Tajikistan atlas data is incomplete: ' + JSON.stringify(atlasCounts));
  }
  console.log('SMOKE phase: country atlas opened');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.country-map-canvas');
    return canvas && canvas.width > 0 && canvas.height > 0;
  }, null, { timeout: 15000 });
  await page.screenshot({ path: 'artifacts/tajikistan-country-map.png' });
  const mapCanvas = page.locator('.country-map-canvas');
  const initialMapPixels = await mapCanvas.evaluate(canvas => {
    const context = canvas.getContext('2d');
    return context.getImageData(0, 0, canvas.width, canvas.height).data;
  });
  await page.locator('.country-map-zoom-in').click();
  await page.waitForTimeout(100);
  const zoomedMapPixels = await mapCanvas.evaluate(canvas => {
    const context = canvas.getContext('2d');
    return context.getImageData(0, 0, canvas.width, canvas.height).data;
  });
  if (initialMapPixels.length !== zoomedMapPixels.length ||
      initialMapPixels.every((value, index) => value === zoomedMapPixels[index])) {
    throw new Error('Tajikistan atlas zoom control did not redraw the map');
  }
  await page.locator('.country-map-reset').click();
  await page.locator('.country-map-close').click();
  await page.locator('#tajikistanMapOverlay').waitFor({ state: 'detached' });

  console.log('SMOKE phase: country atlas render and zoom passed');
  await page.locator('#lightsBtn').click();
  await page.locator('#nightBtn').click();
  await page.waitForTimeout(500);
  await page.locator('#nightBtn').click();
  await page.locator('#cityBtn').click();
  await page.waitForTimeout(300);
  await page.locator('#cityBtn').click();
  await page.waitForTimeout(700);

  await page.locator('#countryMapBtn').click();
  await page.locator('#tajikistanMapOverlay').waitFor({ timeout: 15000 });
  await page.locator('.country-map-close').click();
  await page.waitForTimeout(1200);

  await page.locator('#reset').click();
  await page.waitForTimeout(250);

  await page.screenshot({ path: 'artifacts/dushanbe-drive-desktop.png' });
  console.log('SMOKE phase: desktop interactions passed');
  await page.setViewportSize({ width: 393, height: 852 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'artifacts/dushanbe-drive-mobile.png' });

  const minimapStats = await page.evaluate(() => {
    const canvas = document.querySelector('#miniMapCanvas');
    if (!canvas) return { roadPixels: 0, trafficPixels: 0 };
    const context = canvas.getContext('2d');
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let roadPixels = 0, trafficPixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const pixel = i / 4;
      const px = pixel % canvas.width, py = Math.floor(pixel / canvas.width);
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      if (r > 55 && g > 60 && b > 65 && Math.abs(r - g) < 45) roadPixels++;
      // Ignore the fixed green player arrow at the exact map centre.
      if (Math.hypot(px - canvas.width / 2, py - canvas.height / 2) > 14 &&
          (r > 150 && g > 85 && b < 145 || b > 145 && g > 95 && r < 135)) trafficPixels++;
    }
    return { roadPixels, trafficPixels };
  });
  if (minimapStats.roadPixels < 10 || minimapStats.trafficPixels < 1) {
    throw new Error('Live minimap did not render the city road network and traffic markers: ' + JSON.stringify(minimapStats));
  }

  const state = await page.evaluate(() => ({
    canvas: !!document.querySelector('#game canvas'),
    minimap: !!document.querySelector('#miniMapCanvas') && document.querySelector('#miniMapCanvas').width > 0,
    cityButton: !!document.querySelector('#cityBtn'),
    garageButton: !!document.querySelector('#garageBtn'),
    nightButton: !!document.querySelector('#nightBtn'),
    attribution: !!document.querySelector('#osm-attribution'),
    speed: document.querySelector('#speed')?.textContent || null
  }));
  if (!state.canvas || !state.minimap || !state.cityButton || !state.garageButton || !state.nightButton || !state.attribution) {
    throw new Error('One or more game UI components are missing: ' + JSON.stringify(state));
  }
  if (errors.length) throw new Error('Browser runtime errors:\n' + errors.join('\n'));
  console.log(JSON.stringify({ status: 'passed', state, minimapStats, selectedModels, cityBuildings: buildingSupplement.buildings.length, nationalAtlas: { roads: nationalAtlas.roads.length, places: nationalAtlas.places.length, adminAreas: nationalAtlas.adminAreas.length }, consoleErrors: errors }, null, 2));
} finally {
  if (browser) await browser.close();
  await server.close();
}
