// The rules of a run: one world, one body, twelve light seeds, three falls. Mining takes a block
// out and puts it in the player's pocket; placing spends the pocket. The dark below the abyss line
// costs a life, and losing all three ends the run.
import {
  ABYSS_Y,
  AIR,
  BLOCKS,
  EDIT_COOLDOWN,
  HOTBAR,
  LIVES,
  PLAYER,
  REACH,
  SEEDS,
  START_STOCK,
} from './config.js';
import { createPlayer } from './player.js';
import { createWorld } from './world.js';

export const MODE = { TITLE: 'title', PLAY: 'play', PAUSED: 'paused', WON: 'won', LOST: 'lost' };

export function createGame(random, emit) {
  const world = createWorld(random);
  const body = createPlayer(world);
  const run = {
    mode: MODE.TITLE,
    time: 0,
    taken: 0,
    falls: 0,
    stock: { ...START_STOCK },
    slot: 0,
    message: '',
    messageTimer: 0,
    mineTimer: 0,
    placeTimer: 0,
    titleTime: 0,
    target: null,
    flash: 0,
    hint: '',
  };

  function say(text, seconds = 3.2) {
    run.message = text;
    run.messageTimer = seconds;
  }

  /** Start a fresh run; pass a new random to grow a different world. */
  function start(nextRandom) {
    if (nextRandom) world.regenerate(nextRandom);
    Object.assign(run, {
      mode: MODE.PLAY,
      time: 0,
      taken: 0,
      falls: 0,
      stock: { ...START_STOCK },
      slot: 0,
      messageTimer: 0,
      mineTimer: 0,
      placeTimer: 0,
      target: null,
      flash: 0,
    });
    body.spawn();
    say('Cahaya di atas menunggumu. Klik kiri menambang, klik kanan memasang.', 5.5);
  }

  function showTitle() {
    run.mode = MODE.TITLE;
    body.spawn();
  }

  function look(dx, dy) {
    if (run.mode === MODE.PLAY) body.look(dx, dy);
  }

  /** The cell the player is looking at, or null. */
  function aim() {
    const eye = body.eye();
    const dir = body.direction();
    return world.raycast(eye.x, eye.y, eye.z, dir[0], dir[1], dir[2], REACH);
  }

  function overlapsPlayer(x, y, z) {
    const p = body.player;
    const half = PLAYER.half;
    return (
      p.x + half > x &&
      p.x - half < x + 1 &&
      p.z + half > z &&
      p.z - half < z + 1 &&
      p.y + PLAYER.height > y &&
      p.y < y + 1
    );
  }

  function mine(hit) {
    const block = BLOCKS[hit.id];
    if (!block.mineable) {
      say('Batuan dasar itu tidak mau lepas.');
      return false;
    }
    if (!world.set(hit.x, hit.y, hit.z, AIR)) return false;
    const drop = block.drop ?? hit.id;
    run.stock[drop] = Math.min(999, (run.stock[drop] ?? 0) + 1);
    emit('mine', block.name);
    return true;
  }

  function place(hit) {
    const type = HOTBAR[run.slot];
    if ((run.stock[type] ?? 0) <= 0) {
      say(`${BLOCKS[type].label} habis — tambang dulu.`, 2);
      emit('empty');
      return false;
    }
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    if (world.get(x, y, z) !== AIR) return false;
    if (overlapsPlayer(x, y, z)) {
      say('Tidak bisa menaruh balok di dalam tubuhmu.');
      return false;
    }
    if (!world.set(x, y, z, type)) return false;
    run.stock[type] -= 1;
    emit('place', BLOCKS[type].name);
    return true;
  }

  function collectSeeds() {
    const eye = body.eye();
    for (const seed of world.seeds) {
      if (seed.taken) continue;
      const dx = seed.x - eye.x;
      const dy = seed.y - eye.y;
      const dz = seed.z - eye.z;
      if (dx * dx + dy * dy + dz * dz > 1.5 * 1.5) continue;
      seed.taken = true;
      run.taken += 1;
      emit('pickup', run.taken);
      if (run.taken >= SEEDS) {
        run.mode = MODE.WON;
        run.time = Math.round(run.time);
        emit('win');
      } else {
        say(`Biji cahaya ${run.taken} dari ${SEEDS}.`);
      }
    }
  }

  function fall() {
    run.falls += 1;
    run.flash = 1;
    emit('fall');
    if (run.falls >= LIVES) {
      run.mode = MODE.LOST;
      emit('lose');
      return;
    }
    body.respawn();
    say(`Kegelapan menangkapmu. ${LIVES - run.falls} nyawa tersisa.`, 4);
  }

  function nearestSeed() {
    const eye = body.eye();
    let nearest = Infinity;
    for (const seed of world.seeds) {
      if (seed.taken) continue;
      const d = Math.hypot(seed.x - eye.x, seed.y - eye.y, seed.z - eye.z);
      if (d < nearest) nearest = d;
    }
    return nearest;
  }

  function step(dt, input) {
    if (run.mode !== MODE.PLAY) return;
    run.time += dt;
    run.mineTimer = Math.max(0, run.mineTimer - dt);
    run.placeTimer = Math.max(0, run.placeTimer - dt);
    run.flash = Math.max(0, run.flash - dt * 1.6);

    if (input.select >= 0) run.slot = input.select;

    body.update(dt, input);
    run.target = aim();

    if (input.mine && run.mineTimer <= 0 && run.target) {
      if (mine(run.target)) {
        run.mineTimer = EDIT_COOLDOWN;
        run.target = aim();
      }
    }
    if (input.place && run.placeTimer <= 0 && run.target) {
      if (place(run.target)) {
        run.placeTimer = EDIT_COOLDOWN;
        run.target = aim();
      }
    }

    collectSeeds();
    if (body.player.y < ABYSS_Y) fall();

    run.hint = run.taken < SEEDS ? `Cahaya terdekat ${Math.max(1, Math.round(nearestSeed()))} blok` : '';
    run.messageTimer = Math.max(0, run.messageTimer - dt);
  }

  /** Run the clock and the title camera while the game is not stepping. */
  function tick(dt) {
    run.titleTime += dt;
    run.flash = Math.max(0, run.flash - dt * 1.6);
  }

  function view() {
    if (run.mode !== MODE.TITLE) {
      const eye = body.eye();
      return {
        eye: [eye.x, eye.y, eye.z],
        yaw: body.player.yaw,
        pitch: body.player.pitch,
        target: run.mode === MODE.PLAY ? run.target : null,
        seeds: world.seeds,
        time: run.time,
      };
    }
    const t = run.titleTime;
    const eye = [
      world.spawn.x + Math.sin(t * 0.12) * 1.2,
      world.spawn.y + PLAYER.eye,
      world.spawn.z + Math.cos(t * 0.09) * 0.7,
    ];
    return {
      eye,
      yaw: Math.sin(t * 0.16) * 0.5,
      pitch: -0.1 + Math.sin(t * 0.11) * 0.05,
      target: null,
      seeds: world.seeds,
      time: run.titleTime,
    };
  }

  showTitle();

  return { world, body, run, start, showTitle, look, step, tick, view, aim };
}
