// The DOM layer: shard count, flip countdown, hotbar, score, title, pause and the win/lose screens.
// Nothing here draws the world; it only reads the rule state and puts numbers and classes on screen.
import { FLIP_SECONDS, HOTBAR, KINDS } from './config.js';
import { MODE } from './game.js';

const formatTime = (seconds) => {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const hex = (rgb) => `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;

export function createHud() {
  const el = {
    hud: document.getElementById('hud'),
    dots: Array.from(document.querySelectorAll('#shardDots i')),
    count: document.querySelector('#shardCount b'),
    flipTime: document.getElementById('flipTime'),
    flipBar: document.querySelector('#flipBar span'),
    gravity: document.getElementById('gravityTag'),
    viewName: document.getElementById('viewName'),
    pos: document.getElementById('posReadout'),
    hotbar: document.getElementById('hotbar'),
    toast: document.getElementById('toast'),
    crosshair: document.getElementById('crosshair'),
    title: document.getElementById('title'),
    over: document.getElementById('over'),
    overTitle: document.getElementById('overTitle'),
    overLine: document.getElementById('overLine'),
    overDetail: document.getElementById('overDetail'),
    pause: document.getElementById('pause'),
    banner: document.getElementById('flipBanner'),
    flash: document.getElementById('flash'),
  };

  const slots = HOTBAR.map((id, index) => {
    const kind = KINDS[id];
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = `<span class="key">${index + 1}</span><span class="count">0</span>`
      + `<div class="swatch" style="background:${hex(kind.base)};box-shadow:inset 0 0 0 2px ${hex(kind.band)}33"></div>`
      + `<div class="name">${kind.name}</div>`;
    el.hotbar.appendChild(slot);
    return slot;
  });

  let lastFlips = 0;
  let lastMode = null;

  function cue() {
    el.banner.classList.remove('on');
    el.flash.classList.remove('on');
    // Force the CSS animations to restart even when they fired a moment ago.
    void el.banner.offsetWidth;
    el.banner.classList.add('on');
    el.flash.classList.add('on');
  }

  function update(game) {
    const run = game.run;
    const playing = run.mode === MODE.PLAY || run.mode === MODE.PAUSED;
    el.hud.classList.toggle('on', playing);
    el.title.classList.toggle('hidden', run.mode !== MODE.TITLE);
    el.over.classList.toggle('hidden', run.mode !== MODE.WON && run.mode !== MODE.LOST);
    el.pause.classList.toggle('hidden', run.mode !== MODE.PAUSED);
    el.crosshair.classList.toggle('gone', !playing || run.view === 'third');

    el.dots.forEach((dot, i) => dot.classList.toggle('lit', i < run.shards));
    el.count.textContent = String(run.shards);

    const left = Math.max(0, run.flipIn);
    el.flipTime.textContent = `${left.toFixed(1)}s`;
    el.flipTime.classList.toggle('soon', left < 5);
    el.flipBar.style.width = `${Math.min(100, (left / FLIP_SECONDS) * 100)}%`;
    el.gravity.textContent = run.pull > 0 ? 'GRAVITY PULLS DOWN' : 'GRAVITY PULLS UP — FALL UP';
    el.gravity.style.color = run.pull > 0 ? 'var(--cyan)' : 'var(--gold)';

    el.viewName.textContent = run.view === 'third' ? 'THIRD PERSON' : 'FIRST PERSON';
    el.pos.textContent = `x ${Math.round(game.player.pos.x)} · y ${Math.round(game.player.pos.y)} · z ${Math.round(game.player.pos.z)}`;

    slots.forEach((slot, i) => {
      slot.classList.toggle('on', i === run.slot);
      slot.querySelector('.count').textContent = String(run.counts[HOTBAR[i]] ?? 0);
    });

    if (run.messageTime > 0) {
      el.toast.textContent = run.message;
      el.toast.classList.add('on');
    } else {
      el.toast.classList.remove('on');
    }

    if (run.flips > lastFlips && run.mode === MODE.PLAY) cue();
    lastFlips = run.flips;

    if (run.mode !== lastMode) {
      lastMode = run.mode;
      if (run.mode === MODE.WON) {
        el.overTitle.textContent = 'ALL SHARDS FOUND';
        el.overLine.textContent = 'The isles are yours.';
        el.overDetail.textContent = `6 / 6 star shards · ${formatTime(run.time)} · ${run.flips} flips survived`;
      } else if (run.mode === MODE.LOST) {
        el.overTitle.textContent = 'LOST TO THE SKY';
        el.overLine.textContent = run.cause || 'You fell off the world.';
        el.overDetail.textContent = `${run.shards} / 6 star shards · ${formatTime(run.time)} · gravity keeps turning`;
      }
    }
  }

  return { update, cue };
}
