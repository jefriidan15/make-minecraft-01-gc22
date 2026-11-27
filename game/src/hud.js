// The DOM half of the interface: shard pips, the gravity-flip countdown, the score line, the
// hotbar and the title / pause / end cards. Nothing here draws the game; it only tells the player
// what the numbers are and which way the world is pointing.
import { BLOCKS, HOTBAR, SHARD_COUNT } from './config.js';

const rgb = (c) => `rgb(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)})`;

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function createHud() {
  const hud = document.getElementById('hud');
  const shardPips = Array.from(document.querySelectorAll('#shardRow .shard-pip'));
  const shardCount = document.getElementById('shardCount');
  const flipPanel = document.getElementById('flipPanel');
  const flipFill = document.getElementById('flipFill');
  const flipClock = document.getElementById('flipClock');
  const gravityTag = document.getElementById('gravityTag');
  const scoreText = document.getElementById('scoreText');
  const clockText = document.getElementById('clockText');
  const toastEl = document.getElementById('toast');
  const hotbar = document.getElementById('hotbar');
  const titleScreen = document.getElementById('titleScreen');
  const endScreen = document.getElementById('endScreen');
  const pauseScreen = document.getElementById('pauseScreen');
  const flipFlash = document.getElementById('flipFlash');
  const endKicker = document.getElementById('endKicker');
  const endTitle = document.getElementById('endTitle');
  const endReason = document.getElementById('endReason');
  const endShards = document.getElementById('endShards');
  const endScore = document.getElementById('endScore');
  const endMined = document.getElementById('endMined');
  const endTime = document.getElementById('endTime');

  const slots = HOTBAR.map((id, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(i + 1);
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = rgb(BLOCKS[id].colors.top);
    swatch.style.boxShadow = `inset 0 -7px 0 ${rgb(BLOCKS[id].colors.side)}`;
    const num = document.createElement('span');
    num.className = 'num';
    slot.append(key, swatch, num);
    hotbar.append(slot);
    return { id, slot, num };
  });

  let toastTimer = 0;
  const hudState = { shown: false };

  function setShardDisplay(count) {
    shardPips.forEach((pip, i) => pip.classList.toggle('taken', i < count));
    shardCount.textContent = `${count} / ${SHARD_COUNT}`;
  }

  function update(run, shardTotal) {
    setShardDisplay(shardTotal);
    const fraction = Math.max(0, Math.min(1, run.flipTimer / run.flipPeriod));
    flipFill.style.width = `${fraction * 100}%`;
    flipClock.textContent = clock(run.flipTimer);
    const warning = run.flipTimer <= 6 && run.mode === 'play';
    flipPanel.classList.toggle('warning', warning);
    const flipped = run.gravityDir < 0;
    gravityTag.textContent = flipped ? 'GRAVITY: UP' : 'GRAVITY: DOWN';
    gravityTag.classList.toggle('flipped', flipped);
    scoreText.textContent = `SCORE ${run.score}`;
    clockText.textContent = clock(run.time);
    for (const { id, slot, num } of slots) {
      const count = run.inventory[id] ?? 0;
      num.textContent = String(count);
      slot.classList.toggle('empty', count <= 0);
    }
    slots.forEach((entry, i) => entry.slot.classList.toggle('active', i === run.slot));
    if (toastTimer > 0) {
      toastTimer -= 1 / 60;
      if (toastTimer <= 0) toastEl.classList.remove('show');
    }
  }

  return {
    update,
    setShardDisplay,
    /** A short line of feedback above the hotbar. */
    toast(text, seconds = 2.4) {
      toastEl.textContent = text;
      toastEl.classList.add('show');
      toastTimer = seconds;
    },
    /** The full-screen cue + sound moment when gravity turns over. */
    flipCue() {
      flipFlash.classList.remove('cue');
      // Restart the CSS animation even if a flip just happened.
      void flipFlash.offsetWidth;
      flipFlash.classList.add('cue');
    },
    showTitle() {
      titleScreen.classList.remove('hidden');
      endScreen.classList.add('hidden');
      pauseScreen.classList.add('hidden');
      hud.classList.add('hidden');
      hudState.shown = false;
    },
    showGame() {
      titleScreen.classList.add('hidden');
      endScreen.classList.add('hidden');
      pauseScreen.classList.add('hidden');
      hud.classList.remove('hidden');
      hudState.shown = true;
    },
    showPause() {
      pauseScreen.classList.remove('hidden');
    },
    hidePause() {
      pauseScreen.classList.add('hidden');
    },
    showEnd(kind, run, shardTotal) {
      const won = kind === 'won';
      endKicker.textContent = won ? 'Run Complete' : 'Run Over';
      endTitle.textContent = won ? 'All Shards Gathered' : 'Lost to the Void';
      endTitle.classList.toggle('win', won);
      endReason.textContent = won
        ? 'The six star shards are yours, plucked from the isles and their underside alike.'
        : run.endReason || 'You fell clear of the isles into the deep sky.';
      endShards.textContent = `${shardTotal} / ${SHARD_COUNT}`;
      endScore.textContent = String(run.score);
      endMined.textContent = String(run.mined);
      endTime.textContent = clock(run.time);
      titleScreen.classList.add('hidden');
      endScreen.classList.remove('hidden');
      hud.classList.add('hidden');
      pauseScreen.classList.add('hidden');
    },
    hideEnd() {
      endScreen.classList.add('hidden');
    },
    get shown() { return hudState.shown; },
  };
}
