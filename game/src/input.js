// Keyboard and mouse. Pointer lock gives the mouse look; there is also a drag fallback so the game
// stays playable when a browser refuses the lock. Clicks, wheel steps and one-shot keys (R, V) are
// queued here and taken by the game loop, so no event handler touches game state directly.
export function createInput(canvas) {
  const keys = new Set();
  const look = { dx: 0, dy: 0 };
  const press = { mine: 0, place: 0 };
  const actions = { restart: false, view: false };
  let locked = false;
  let mineHeld = false;
  let placeHeld = false;
  let slotDelta = 0;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let wheelAccum = 0;
  let active = false;

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'KeyR') actions.restart = true;
    if (event.code === 'KeyV') actions.view = true;
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function requestLock() {
    if (locked) return;
    const promise = canvas.requestPointerLock?.();
    if (promise && typeof promise.catch === 'function') promise.catch(() => {});
  }

  function onMouseDown(event) {
    if (!locked) {
      // Ask for the lock, but keep playing if the browser refuses it: a held button then turns
      // the mouse into a look-drag instead, and clicks still mine and place.
      requestLock();
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
    }
    if (!active) return;
    if (event.button === 0) {
      mineHeld = true;
      press.mine += 1;
    } else if (event.button === 2) {
      placeHeld = true;
      press.place += 1;
    }
  }

  function onMouseUp(event) {
    if (event.button === 0) mineHeld = false;
    if (event.button === 2) placeHeld = false;
    if (event.buttons === 0) dragging = false;
  }

  function onMouseMove(event) {
    if (locked) {
      look.dx += event.movementX ?? 0;
      look.dy += event.movementY ?? 0;
      return;
    }
    if (!dragging) return;
    look.dx += event.clientX - lastX;
    look.dy += event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
  }

  function onWheel(event) {
    wheelAccum += event.deltaY > 0 ? 1 : -1;
    event.preventDefault();
  }

  function onLockChange() {
    locked = document.pointerLockElement === canvas;
    if (!locked) {
      mineHeld = false;
      placeHeld = false;
      dragging = false;
    }
  }

  function onBlur() {
    keys.clear();
    mineHeld = false;
    placeHeld = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('pointerlockchange', onLockChange);
  document.addEventListener('contextmenu', onContextMenu);

  return {
    requestLock,
    setActive(value) {
      active = value;
      if (!value) {
        mineHeld = false;
        placeHeld = false;
      }
    },
    isLocked: () => locked,
    mineHeld: () => mineHeld,
    placeHeld: () => placeHeld,
    wasDragging: () => dragging,
    look() {
      const out = { dx: look.dx, dy: look.dy };
      look.dx = 0;
      look.dy = 0;
      return out;
    },
    takePress() {
      const out = { mine: press.mine, place: press.place };
      press.mine = 0;
      press.place = 0;
      return out;
    },
    takeAction(name) {
      const value = actions[name];
      actions[name] = false;
      return value;
    },
    takeSlotDelta() {
      const out = wheelAccum;
      wheelAccum = 0;
      return out;
    },
    keys,
    move() {
      const forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
      const strafe = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      const jump = keys.has('Space');
      return { forward, strafe, jump };
    },
    clear() {
      keys.clear();
      press.mine = 0;
      press.place = 0;
    },
  };
}
