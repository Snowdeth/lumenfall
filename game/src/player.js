// The body of the player under inverted gravity. It is a plain axis-aligned box that is pulled
// up into the stone overhead: walk under a hole and you rise, hold Shift to sink, and press space
// to kick yourself away from the ceiling and fall back up to it.
import { PLAYER } from './config.js';

export function createPlayer(world) {
  const player = {
    x: world.spawn.x,
    y: world.spawn.y,
    z: world.spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: -0.28,
    grounded: false,
    bob: 0,
    bobPhase: 0,
    jumpHeld: false,
    safeTimer: 0,
    safe: { x: world.spawn.x, y: world.spawn.y, z: world.spawn.z },
  };

  /** Does the box at this position touch a solid block? */
  function collides(x, y, z) {
    const h = PLAYER.half - 0.0001;
    const x0 = Math.floor(x - h);
    const x1 = Math.floor(x + h);
    const y0 = Math.floor(y + 0.0001);
    const y1 = Math.floor(y + PLAYER.height - 0.0001);
    const z0 = Math.floor(z - h);
    const z1 = Math.floor(z + h);
    for (let yy = y0; yy <= y1; yy += 1) {
      for (let zz = z0; zz <= z1; zz += 1) {
        for (let xx = x0; xx <= x1; xx += 1) {
          if (world.solid(xx, yy, zz)) return true;
        }
      }
    }
    return false;
  }

  /** Move one axis in small steps; true if something solid stopped the move. */
  function moveAxis(axis, amount) {
    if (amount === 0) return false;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.2));
    const step = amount / steps;
    for (let i = 0; i < steps; i += 1) {
      const next = player[axis] + step;
      const nx = axis === 'x' ? next : player.x;
      const ny = axis === 'y' ? next : player.y;
      const nz = axis === 'z' ? next : player.z;
      if (collides(nx, ny, nz)) return true;
      player[axis] = next;
    }
    return false;
  }

  function spawn() {
    player.x = world.spawn.x;
    player.y = world.spawn.y;
    player.z = world.spawn.z;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.grounded = false;
    player.safeTimer = 0;
    player.safe = { x: player.x, y: player.y, z: player.z };
  }

  function respawn() {
    player.x = player.safe.x;
    player.y = player.safe.y;
    player.z = player.safe.z;
    player.vx = 0;
    player.vy = 0;
    player.vz = 0;
    player.grounded = false;
    player.safeTimer = 0;
  }

  function look(dx, dy) {
    player.yaw += dx;
    player.pitch -= dy;
    if (player.pitch > 1.45) player.pitch = 1.45;
    if (player.pitch < -1.45) player.pitch = -1.45;
  }

  function update(dt, input) {
    const speed = input.sprint ? PLAYER.sprint : PLAYER.walk;
    const sin = Math.sin(player.yaw);
    const cos = Math.cos(player.yaw);
    let wishX = sin * input.forward + cos * input.strafe;
    let wishZ = -cos * input.forward + sin * input.strafe;
    const length = Math.hypot(wishX, wishZ);
    if (length > 1) {
      wishX /= length;
      wishZ /= length;
    }
    wishX *= speed;
    wishZ *= speed;

    const friction = player.grounded ? PLAYER.frictionGround : PLAYER.frictionAir;
    const blend = 1 - Math.exp(-friction * dt);
    player.vx += (wishX - player.vx) * blend;
    player.vz += (wishZ - player.vz) * blend;

    if (input.descend) {
      player.vy -= PLAYER.descendGravity * dt;
      if (player.vy < -PLAYER.descendSpeed) player.vy = -PLAYER.descendSpeed;
    } else {
      player.vy += PLAYER.gravity * dt;
      if (player.vy > PLAYER.riseCap) player.vy = PLAYER.riseCap;
    }

    if (input.jump && !player.jumpHeld && player.grounded && !input.descend) {
      player.vy = -PLAYER.jump;
      player.grounded = false;
    }
    player.jumpHeld = input.jump || input.descend;

    if (moveAxis('x', player.vx * dt)) player.vx = 0;
    if (moveAxis('z', player.vz * dt)) player.vz = 0;
    const blocked = moveAxis('y', player.vy * dt);
    player.grounded = false;
    if (blocked) {
      if (player.vy > 0) player.grounded = true;
      player.vy = 0;
    }

    // A place to come back to: somewhere quiet under solid stone for a moment.
    const steady = player.grounded && Math.abs(player.vx) + Math.abs(player.vz) < 3;
    if (steady) {
      player.safeTimer += dt;
      if (player.safeTimer > PLAYER.safeAfter) {
        player.safeTimer = 0;
        player.safe.x = player.x;
        player.safe.y = player.y;
        player.safe.z = player.z;
      }
    } else {
      player.safeTimer = 0;
    }

    const pace = Math.hypot(player.vx, player.vz);
    player.bobPhase += dt * (player.grounded ? pace * 1.8 : 0.8);
    const targetBob = player.grounded ? Math.sin(player.bobPhase) * 0.026 : 0;
    player.bob += (targetBob - player.bob) * Math.min(1, dt * 12);
  }

  function eye() {
    return { x: player.x, y: player.y + PLAYER.eye + player.bob, z: player.z };
  }

  function direction() {
    const cp = Math.cos(player.pitch);
    return [Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp];
  }

  return { player, update, look, spawn, respawn, eye, direction, collides };
}
