// The screens and the HUD, as plain DOM over the WebGL canvas. Title, how-to-play, pause, the win
// and the fall all come from here; during play the HUD shows the seeds, the lives and the hotbar.
import { BLOCKS, HOTBAR, LIVES, SEEDS } from './config.js';

const fmt = (seconds) => {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

const clock = (seconds) => {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const seedPips = () => Array.from({ length: SEEDS }, (_, i) => `<i data-seed="${i}"></i>`).join('');
const lifePips = () => Array.from({ length: LIVES }, (_, i) => `<i data-life="${i}"></i>`).join('');

export function createUI(onAction) {
  const screen = document.getElementById('screen');
  const hud = document.getElementById('hud');
  const crosshair = document.getElementById('crosshair');
  const seedCount = document.getElementById('seed-count');
  const seedRow = document.getElementById('seed-pips');
  const lifeRow = document.getElementById('life-pips');
  const hudTime = document.getElementById('hud-time');
  const hint = document.getElementById('hint');
  const flash = document.getElementById('flash');
  const hotbar = document.getElementById('hotbar');

  let shown = '';
  let signal = '';
  let stamp = '';

  seedRow.innerHTML = seedPips();
  lifeRow.innerHTML = lifePips();
  hotbar.innerHTML = HOTBAR.map(
    (id, index) => `
      <div class="slot" data-slot="${index}">
        <span class="key">${index + 1}</span>
        <span class="swatch" style="--swatch: rgb(${BLOCKS[id].color.map((c) => Math.round(c * 255)).join(', ')})"></span>
        <span class="slot-name">${BLOCKS[id].label}</span>
        <span class="slot-count" id="slot-count-${index}">0</span>
      </div>`,
  ).join('');

  screen.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    onAction(button.dataset.action);
  });

  function stats(run) {
    return `<div class="stats">
      <div><span>Biji cahaya</span><strong>${run.taken} / ${SEEDS}</strong></div>
      <div><span>Jatuh</span><strong>${run.falls} / ${LIVES}</strong></div>
      <div><span>Waktu</span><strong>${fmt(run.time)}</strong></div>
    </div>`;
  }

  function title() {
    return `<div class="veil">
      <div class="panel">
        <p class="kicker">Voxel gravitasi terbalik</p>
        <h1>LUMEN<span>FALL</span></h1>
        <p class="tagline">Cahaya yang jatuh ke atas.</p>
        <p class="blurb">Tidak ada lantai. Kamu jatuh ke atas, ke langit-langit batu, dan berjalan tergantung di sana. Tambang batu di atas kepalamu, pasang balok, dan bawa pulang dua belas biji cahaya dari ruang-ruang terdalam.</p>
        <div class="actions">
          <button data-action="start">Mulai</button>
          <button class="ghost" data-action="help">Cara main</button>
        </div>
        <p class="foot">WASD jalan · Spasi lompat ke bawah · Shift turun · Klik tambang &amp; pasang · Esc menu</p>
      </div>
    </div>`;
  }

  function howto() {
    return `<div class="veil">
      <div class="panel wide">
        <p class="kicker">Cara main</p>
        <h2>Berjalan di atap dunia</h2>
        <div class="grid">
          <div>
            <h3>Gravitasi terbalik</h3>
            <p>Gaya tarik menarikmu ke atas. Kamu berdiri di langit-langit dan jatuh ke atas. Spasi mendorongmu ke bawah, Shift menurunkamu pelan-pelan.</p>
          </div>
          <div>
            <h3>Tambang &amp; bangun</h3>
            <p>Klik kiri menghancurkan balok dan menambah persediaan. Klik kanan memasang balok pilihan (1-4). Balok yang kamu pasang bisa menutup jalanmu sendiri.</p>
          </div>
          <div>
            <h3>Biji cahaya</h3>
            <p>Dua belas biji bersembunyi di dalam batu: empat kubah di langit-langit dan dua lentera di ujung kolom yang menggantung di atas jurang.</p>
          </div>
          <div>
            <h3>Jatuh</h3>
            <p>Tidak ada lantai di bawahmu. Tiga kali jatuh ke dalam gelap dan permainan selesai. Naik ke celah di atas untuk masuk ruang, turun dengan hati-hati.</p>
          </div>
        </div>
        <div class="actions">
          <button data-action="back">Kembali</button>
          <button class="ghost" data-action="start">Mulai</button>
        </div>
      </div>
    </div>`;
  }

  function paused(run) {
    return `<div class="veil soft">
      <div class="panel">
        <p class="kicker">Berhenti sejenak</p>
        <h2>Dunia menunggu</h2>
        ${stats(run)}
        <div class="actions">
          <button data-action="resume">Lanjut</button>
          <button class="ghost" data-action="help">Cara main</button>
          <button class="ghost" data-action="restart">Dunia baru</button>
        </div>
      </div>
    </div>`;
  }

  function won(run) {
    return `<div class="veil">
      <div class="panel">
        <p class="kicker">Dua belas cahaya</p>
        <h2>Langit-langit menyala</h2>
        <p class="blurb">Setiap biji cahaya sudah di tanganmu. Ruang-ruang di dalam batu berpendar, dan jalan pulang terasa dekat.</p>
        ${stats(run)}
        <div class="actions">
          <button data-action="restart">Dunia baru</button>
        </div>
      </div>
    </div>`;
  }

  function lost(run) {
    return `<div class="veil">
      <div class="panel">
        <p class="kicker">Kegelapan</p>
        <h2>Kamu jatuh tiga kali</h2>
        <p class="blurb">Tidak ada lantai yang menahannya. Dunia masih punya cahaya yang belum kau bawa pulang.</p>
        ${stats(run)}
        <div class="actions">
          <button data-action="restart">Coba dunia baru</button>
          <button class="ghost" data-action="help">Cara main</button>
        </div>
      </div>
    </div>`;
  }

  function update(game, helpOpen) {
    const { run } = game;
    const next = helpOpen ? 'help' : run.mode;
    if (next !== shown) {
      shown = next;
      if (next === 'title') screen.innerHTML = title();
      else if (next === 'help') screen.innerHTML = howto();
      else if (next === 'paused') screen.innerHTML = paused(run);
      else if (next === 'won') screen.innerHTML = won(run);
      else if (next === 'lost') screen.innerHTML = lost(run);
      else screen.innerHTML = '';
    }

    const playing = run.mode === 'play' && !helpOpen;
    hud.classList.toggle('hide', !playing);
    crosshair.classList.toggle('hide', !playing);
    screen.classList.toggle('hide', playing);

    if (!playing) {
      flash.style.opacity = '0';
      return;
    }

    const nextStamp = clock(run.time);
    if (nextStamp !== stamp) {
      stamp = nextStamp;
      hudTime.textContent = nextStamp;
    }

    const message = run.messageTimer > 0 ? run.message : '';
        const signature = `${run.taken}|${run.falls}|${run.slot}|${run.stock[1]}|${run.stock[2]}|${run.stock[3]}|${run.stock[4]}|${message}|${run.hint}`;
    seedCount.textContent = `${run.taken}/${SEEDS}`;
    for (let i = 0; i < SEEDS; i += 1) seedRow.children[i].className = i < run.taken ? 'on' : '';
    for (let i = 0; i < LIVES; i += 1) lifeRow.children[i].className = i < run.falls ? 'spent' : '';
    for (let i = 0; i < HOTBAR.length; i += 1) {
      const id = HOTBAR[i];
      document.getElementById(`slot-count-${i}`).textContent = String(run.stock[id] ?? 0);
      hotbar.children[i].classList.toggle('active', i === run.slot);
    }
    if (signature !== signal) {
      signal = signature;
      hint.textContent = message || run.hint;
      hint.classList.toggle('quiet', !message);
    }
    flash.style.opacity = String(Math.min(0.65, run.flash));
  }

  return { update };
}
