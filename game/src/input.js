// Keyboard, mouse and pointer lock. The rest of the game only ever sees a snapshot of the
// controls, plus one-shot values (the mouse look delta, the hotbar key) that are drained each frame.
const SENSITIVITY = 0.0022;

export function createInput(canvas) {
  const keys = new Set();
  let lookX = 0;
  let lookY = 0;
  let mine = false;
  let place = false;
  let select = -1;
  let locked = false;
  let onLock = () => {};

  function keyAction(code) {
    if (code === 'Digit1') select = 0;
    else if (code === 'Digit2') select = 1;
    else if (code === 'Digit3') select = 2;
    else if (code === 'Digit4') select = 3;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (event.code === 'Space') event.preventDefault();
      return;
    }
    keys.add(event.code);
    keyAction(event.code);
    if (event.code === 'Space' || event.code === 'Tab') event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    mine = false;
    place = false;
  });

  window.addEventListener('mousemove', (event) => {
    if (!locked) return;
    lookX += event.movementX * SENSITIVITY;
    lookY += event.movementY * SENSITIVITY;
  });

  canvas.addEventListener('mousedown', (event) => {
    if (!locked) return;
    if (event.button === 0) mine = true;
    if (event.button === 2) place = true;
  });

  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mine = false;
    if (event.button === 2) place = false;
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('wheel', (event) => {
    if (!locked) return;
    event.preventDefault();
    select = ((select + (event.deltaY > 0 ? 1 : -1)) % 4 + 4) % 4;
    if (select < 0) select = 0;
  }, { passive: false });

  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      mine = false;
      place = false;
      keys.clear();
    }
    onLock(locked);
  });

  function requestLock() {
    if (document.pointerLockElement === canvas) return;
    const request = canvas.requestPointerLock();
    if (request && typeof request.catch === 'function') request.catch(() => {});
  }

  function exitLock() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function takeLook() {
    const value = { x: lookX, y: lookY };
    lookX = 0;
    lookY = 0;
    return value;
  }

  function takeSelect() {
    const value = select;
    select = -1;
    return value;
  }

  function snapshot() {
    return {
      forward: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
      strafe: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
      jump: keys.has('Space'),
      descend: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      sprint: keys.has('ControlLeft') || keys.has('KeyR'),
      mine,
      place,
    };
  }

  function reset() {
    keys.clear();
    mine = false;
    place = false;
    lookX = 0;
    lookY = 0;
  }

  return {
    snapshot,
    takeLook,
    takeSelect,
    requestLock,
    exitLock,
    reset,
    isLocked: () => locked,
    onLockChange: (fn) => {
      onLock = fn;
    },
  };
}
