// Boot and the one loop. Input is drained once a frame, the rules advance in fixed 1/60 s steps,
// and the renderer paints wherever the camera ended up. Screens are DOM; the world is WebGL.
//
// ?seed=N fixes the world. ?shot=start|play|end stages a scene for a screenshot and sets
// window.__shotReady once it has been painted.
import { STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createGame, MODE } from './game.js';
import { createInput } from './input.js';
import { createRandom } from './random.js';
import { createRenderer } from './render.js';
import { createUI } from './ui.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const startSeed = Number.isInteger(seedParam) ? seedParam : (Math.random() * 4294967296) >>> 0;
const shot = params.get('shot');
const MAX_STEPS = 5;

const canvas = document.getElementById('view');
const audio = createAudio();
const game = createGame(createRandom(startSeed), handleEvent);
const renderer = createRenderer(canvas, game.world);
const input = createInput(canvas);
const ui = createUI(handleAction);
let helpOpen = false;
let accumulator = 0;
let last = performance.now();
let shotFrames = 0;

if (!renderer) {
  document.getElementById('screen').innerHTML =
    '<div class="veil"><div class="panel"><h2>WebGL tidak tersedia</h2><p class="blurb">Lumenfall butuh WebGL di Chrome. Nyalakan akselerasi perangkat keras lalu muat ulang halaman.</p></div></div>';
}

function handleEvent(type, value) {
  if (type === 'mine') audio.mine(value);
  else if (type === 'place') audio.place();
  else if (type === 'pickup') audio.pickup(value);
  else if (type === 'fall') audio.fall();
  else if (type === 'win') audio.win();
  else if (type === 'lose') audio.lose();
  else if (type === 'empty') audio.click();
}

function pause() {
  if (game.run.mode !== MODE.PLAY) return;
  game.run.mode = MODE.PAUSED;
  input.reset();
  input.exitLock();
}

function play() {
  game.run.mode = MODE.PLAY;
  helpOpen = false;
  input.reset();
  input.requestLock();
}

function newRun() {
  audio.unlock();
  const seed = (Math.random() * 4294967296) >>> 0;
  game.start(createRandom(seed));
  helpOpen = false;
  input.reset();
  input.requestLock();
}

function handleAction(action) {
  if (action === 'start') {
    audio.unlock();
    audio.click();
    if (game.run.mode === MODE.PAUSED) play();
    else newRun();
  } else if (action === 'help') {
    audio.click();
    helpOpen = true;
  } else if (action === 'back') {
    audio.click();
    helpOpen = false;
  } else if (action === 'resume') {
    audio.unlock();
    audio.click();
    play();
  } else if (action === 'restart') {
    newRun();
  }
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  let w = width;
  let h = width / VIEW.aspect;
  if (h > height) {
    h = height;
    w = height * VIEW.aspect;
  }
  canvas.style.width = `${Math.round(w)}px`;
  canvas.style.height = `${Math.round(h)}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  renderer.resize(Math.max(2, Math.round(w * dpr)), Math.max(2, Math.round(h * dpr)));
}

window.addEventListener('resize', resize);

window.addEventListener('keydown', (event) => {
  if (event.code !== 'Escape') return;
  if (helpOpen) {
    helpOpen = false;
    return;
  }
  pause();
});

canvas.addEventListener('click', () => {
  if (game.run.mode === MODE.PLAY && !input.isLocked()) input.requestLock();
});

input.onLockChange((locked) => {
  if (!locked && game.run.mode === MODE.PLAY) pause();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

/** Run forwards the first moments of a staged scene so nothing is mid-air in the screenshot. */
function stage() {
  if (shot === 'play' || shot === 'end') {
    game.start(null);
    const controls = {
      forward: 0,
      strafe: 0,
      jump: false,
      descend: false,
      sprint: false,
      mine: false,
      place: false,
      select: -1,
    };
    for (let i = 0; i < 40; i += 1) game.step(STEP, controls);
    game.run.messageTimer = 2.4;
  }
  if (shot === 'end') {
    for (const seed of game.world.seeds) seed.taken = true;
    game.run.taken = 12;
    game.run.falls = 1;
    game.run.time = 613;
    game.run.mode = MODE.WON;
    game.run.messageTimer = 0;
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (game.run.mode === MODE.PLAY) {
    const look = input.takeLook();
    game.look(look.x, look.y);
    const select = input.takeSelect();
    const controls = input.snapshot();
    controls.select = select;
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < MAX_STEPS) {
      game.step(STEP, controls);
      accumulator -= STEP;
      steps += 1;
      if (game.run.mode !== MODE.PLAY) break;
    }
    if (game.run.mode !== MODE.PLAY) {
      accumulator = 0;
      input.reset();
      input.exitLock();
    }
  } else {
    input.takeLook();
    input.takeSelect();
    accumulator = 0;
    game.tick(dt);
  }

  ui.update(game, helpOpen);
  renderer.sync();
  renderer.draw(game.view());

  if (shot) {
    shotFrames += 1;
    if (shotFrames >= 3) window.__shotReady = true;
  }
}

resize();
if (shot) stage();
requestAnimationFrame(frame);
