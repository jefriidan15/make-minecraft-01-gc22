// Keyboard and mouse: WASD for feet, the mouse for the eyes (under pointer lock), the two buttons
// for mining and placing, 1–3 for the hotbar, V for the camera and R to start over. Edge-triggered
// keys are collected and handed out once, so one press is one action.
const LOOK_SPEED = 0.0023;

export function createInput(canvas) {
  const held = new Set();
  const state = {
    lookX: 0, lookY: 0,
    dig: false, place: false,
    slot: -1,
    jumpPressed: false,
    restart: false,
    toggleView: false,
    cycleSlot: 0,
  };

  function onKeyDown(event) {
    if (event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Space') state.jumpPressed = true;
    if (event.code === 'KeyR') state.restart = true;
    if (event.code === 'KeyV') state.toggleView = true;
    if (event.code === 'KeyQ') state.cycleSlot = 1;
    if (event.code === 'Tab') { event.preventDefault(); state.cycleSlot = 1; }
    if (event.code.startsWith('Digit')) {
      const digit = Number.parseInt(event.code.slice(5), 10);
      if (digit >= 1 && digit <= 4) state.slot = digit - 1;
    }
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    if (document.pointerLockElement !== canvas) return;
    state.lookX += event.movementX * LOOK_SPEED;
    state.lookY -= event.movementY * LOOK_SPEED;
  }

  function onMouseDown(event) {
    if (document.pointerLockElement !== canvas) return;
    if (event.button === 0) state.dig = true;
    if (event.button === 2) state.place = true;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);

  const input = {
    /** Point-lock the canvas; the browser wants this to come from a click. */
    requestLock() {
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
    },
    get locked() {
      return document.pointerLockElement === canvas;
    },
    exitLock() {
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
    /** Move axes for this frame: forward is -1/0/1, strafe is -1/0/1. */
    axes() {
      const forward = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
      const strafe = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
      return { forward, strafe };
    },
    /** Take this frame's mouse look, buttons, key edges and clear them. */
    consume() {
      const out = {
        lookX: state.lookX,
        lookY: state.lookY,
        dig: state.dig,
        place: state.place,
        slot: state.slot,
        jumpPressed: state.jumpPressed,
        jump: held.has('Space') || state.jumpPressed,
        restart: state.restart,
        toggleView: state.toggleView,
        cycleSlot: state.cycleSlot,
        forward: (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0),
        strafe: (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0),
      };
      state.lookX = 0; state.lookY = 0;
      state.dig = false; state.place = false;
      state.slot = -1;
      state.jumpPressed = false;
      state.restart = false;
      state.toggleView = false;
      state.cycleSlot = 0;
      return out;
    },
    clear() {
      held.clear();
      state.dig = false; state.place = false; state.jumpPressed = false;
      state.lookX = 0; state.lookY = 0;
    },
  };
  return input;
}
