// v2: one finger on the board places; a second finger anywhere rotates, holds
// and, held down, soft drops.
(function () {
  'use strict';
  const E = window.Engine;

  const SWIPE_PX = 22;       // second finger: movement that counts as a swipe
  const TRAIL_MS = 400;      // finger positions kept for the release guard
  const LIFT_CELLS = 2;      // floating piece sits this far above the finger
  const SHOWN_ROWS = 22;     // 20 visible plus 2 spawn rows
  const MARGIN_ROWS = 1.6;   // touchable space under the board
  const SIDE_PX = 46;        // least width kept each side for hold and next
  const PREVIEWS = 5;
  const CLEAR_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'QUAD'];
  // Attack (lines sent), as in modern guideline games. Score is the total.
  const ATTACK = { clear: [0, 0, 1, 2, 4], T: [0, 2, 4, 6], 'T-MINI': [0, 0, 1] };
  const COMBO_ATTACK = [0, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5];   // by combo count; 5 from then on
  const B2B_ATTACK = 1;
  const SURGE_MIN = 4;   // a back-to-back chain this long or longer surges when it breaks
  const PERFECT_ATTACK = 10;
  const BURSTS = [0, 3, 6, 10, 16];   // explosions by lines cleared; doubled for T-spins
  const BURST_MS = 400;               // each explosion is ten frames of 40 ms
  const BURST_SPREAD_MS = 180;        // explosions start at random moments within this
  const TEXT_MS = 1000;
  const LOCK_DELAY_MS = 500;          // gravity locks a piece after it rests this long
  const SOFT_LOCK_FACTOR = 2;         // ...and this many times longer once it has been soft dropped
  const BOUNCE_MS = 260;
  const BOUNCE_ROWS = 2;              // the board dips this far at 100% intensity
  // Feature flag. Off: iOS Safari only ticks for a switch flipped by a real
  // finger, never from code, so haptics can't work there for now.
  const HAPTICS = false;
  const BUZZ_GAP_MS = 35;             // light moves are not allowed to buzz faster than this
  const DEFAULTS = {
    gravity: true, speed: 1,          // speeds are in blocks per second
    softSpeed: 9,
    slipGuard: 80,                    // ms of finger movement ignored just before a release
    hapticPlace: false, hapticMove: false, hapticClear: false,
    bounce: false, bounceAmount: 50,
  };
  const UNDO_COOLDOWN_MS = 15000;
  const UNDO_DEPTH = 10;

  const COLORS = {
    I: '#31c7ef', O: '#f7d308', T: '#ad4d9c', S: '#42b642',
    Z: '#ef2029', J: '#4d6dd6', L: '#ef7921',
  };

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d');
  const overEl = document.getElementById('over');
  const undoBtn = document.getElementById('undo');
  const menuEl = document.getElementById('menu');
  if (!HAPTICS) document.getElementById('haptics').remove();
  const menuBtn = document.getElementById('menuBtn');

  let board, nextFromBag, queue, piece, held, canHold, lines, pieces, over;
  let score, b2b, combo;   // b2b and combo count up from 0 at their second clear; -1 is none
  let clock;   // play time for PPS: { ms banked, from: running since, or null }
  let cursor = null;    // finger on the board
  const swipes = new Map();   // other fingers, by pointer id: gestures, or held for soft drop
  let softened = false; // the piece has been soft dropped, so it locks more slowly
  let flash = null;     // last gesture, shown briefly
  let menuOpen = false;
  let bounceT0 = null;  // when the board last dipped
  let spin = null;      // the last rotation, while nothing has moved the piece since
  let effects = [];     // clear text and explosions, animated on top of the board
  let animating = false;
  let undoStack = [];   // a snapshot from before each placement
  let undoReadyAt = 0;
  let undoTimer = null;
  let view;

  // ---- settings ----

  const settings = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem('flicktris.settings'));
    for (const key of Object.keys(DEFAULTS)) {
      if (saved && typeof saved[key] === typeof DEFAULTS[key]) settings[key] = saved[key];
    }
  } catch (e) { /* storage blocked or corrupt: use the defaults */ }
  const LIMITS = { speed: [0.1, 20], softSpeed: [1, 60], slipGuard: [0, 300], bounceAmount: [0, 100] };
  const WHOLE = ['slipGuard', 'bounceAmount'];
  const clamp = (key, v) => Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], WHOLE.includes(key) ? Math.round(v) : v));
  settings.speed = clamp('speed', settings.speed);
  settings.softSpeed = clamp('softSpeed', settings.softSpeed);
  settings.slipGuard = clamp('slipGuard', settings.slipGuard);
  settings.bounceAmount = Math.min(100, Math.max(0, settings.bounceAmount));

  const fields = [...menuEl.querySelectorAll('[data-key]')];

  function showSettings() {
    for (const f of fields) {
      if (f.type === 'checkbox') f.checked = settings[f.dataset.key];
      else f.value = settings[f.dataset.key];
    }
  }

  for (const f of fields) {
    f.addEventListener('input', () => {
      const key = f.dataset.key;
      if (f.type === 'checkbox') {
        settings[key] = f.checked;
      } else {
        const v = parseFloat(f.value);
        if (!Number.isFinite(v)) return;   // half-typed; keep the old value
        settings[key] = clamp(key, v);
      }
      try { localStorage.setItem('flicktris.settings', JSON.stringify(settings)); } catch (e) { /* storage blocked */ }
      // Ticking a haptic box plays a sample, so it can be felt straight away.
      if (f.checked && key.startsWith('haptic')) buzz(key.slice(6), 2);
    });
    f.addEventListener('change', showSettings);   // tidy up what was typed
  }
  showSettings();

  // The PPS clock starts at the first touch or lock of a game, and stops
  // while the menu is open and once the game is over.
  function clockRun(on) {
    const now = performance.now();
    if (!on && clock.from !== null) {
      clock.ms += now - clock.from;
      clock.from = null;
    } else if (on && clock.from === null && !over && !menuOpen) {
      clock.from = now;
    }
  }
  const playMs = () => clock.ms + (clock.from === null ? 0 : performance.now() - clock.from);
  const pps = () => (pieces && playMs() > 0 ? pieces / (playMs() / 1000) : 0);
  setInterval(() => { if (clock.from !== null) draw(); }, 250);   // PPS keeps falling while idle

  function toggleMenu(open) {
    if (open) clockRun(false);
    menuOpen = open;
    if (!open && (clock.ms > 0 || pieces > 0)) clockRun(true);
    menuEl.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open);
  }

  menuBtn.addEventListener('click', () => toggleMenu(!menuOpen));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') toggleMenu(false); });

  // ---- haptics ----

  // Android has navigator.vibrate. iOS doesn't, but since iOS 18 toggling a
  // switch checkbox ticks the Taptic Engine, so there we click a hidden
  // switch's label. iOS only allows that inside a touch handler (and newer
  // versions may not allow it from code at all), so every buzz is started
  // from one; the menu has a real switch and a button to tell which works.
  const canVibrate = typeof navigator.vibrate === 'function';
  const tickEl = document.createElement('label');
  tickEl.setAttribute('aria-hidden', 'true');
  // On screen but invisible: some iOS versions skip the tick for elements
  // that are display:none or far off screen.
  tickEl.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;overflow:hidden;opacity:0.01;pointer-events:none';
  tickEl.innerHTML = '<input type="checkbox" switch tabindex="-1">';
  if (HAPTICS) document.body.appendChild(tickEl);
  const tick = () => tickEl.click();
  const VIBRATE = { Move: () => 10, Place: () => 25, Clear: n => [30 + 15 * n, 50, 30 + 15 * n] };
  const TICKS = { Move: () => 1, Place: () => 1, Clear: n => 1 + n };   // iOS: one tick per pulse
  const TICK_GAP_MS = 60;
  let lastBuzz = 0;
  let busyUntil = 0;   // a clear is still playing; moves must not cut it off
  let tickTimers = [];

  // kind: 'Place', 'Move' (light) or 'Clear' (heavy, scaled by lines).
  function buzz(kind, n = 1) {
    if (!HAPTICS || !settings['haptic' + kind]) return;
    const now = performance.now();
    if (kind === 'Move' && (now - lastBuzz < BUZZ_GAP_MS || now < busyUntil)) return;
    lastBuzz = now;
    if (canVibrate) {
      navigator.vibrate(VIBRATE[kind](n));
      if (kind === 'Clear') busyUntil = now + 150 + 30 * n;
      return;
    }
    tickTimers.forEach(clearTimeout);
    tick();   // the first tick right away, while still inside the touch handler
    const ticks = TICKS[kind](n);
    tickTimers = [];
    for (let i = 1; i < ticks; i++) tickTimers.push(setTimeout(tick, i * TICK_GAP_MS));
    if (kind === 'Clear') busyUntil = now + ticks * TICK_GAP_MS;
  }

  if (HAPTICS) document.getElementById('hapticCode').addEventListener('click', () => canVibrate ? navigator.vibrate(25) : tick());

  // ---- game ----

  function reset() {
    cursor = null;
    swipes.clear();
    board = E.emptyBoard();
    nextFromBag = E.makeBag();
    queue = Array.from({ length: PREVIEWS }, nextFromBag);
    held = null;
    lines = 0;
    pieces = 0;
    score = 0;
    clock = { ms: 0, from: null };
    b2b = -1;
    combo = -1;
    over = false;
    overEl.hidden = true;
    undoStack = [];
    undoReadyAt = 0;
    effects = [];
    bounceT0 = null;
    updateUndo();
    nextPiece();
  }

  function snapshot(type) {
    undoStack.push({
      board: board.map(row => row.slice()),
      type,
      held,
      canHold,
      queue: queue.slice(),
      lines,
      pieces,
      score,
      b2b,
      combo,
      bag: nextFromBag.save(),
    });
    if (undoStack.length > UNDO_DEPTH) undoStack.shift();
    updateUndo();
  }

  function undo() {
    if (!undoStack.length || performance.now() < undoReadyAt) return;
    const s = undoStack.pop();
    board = s.board;
    held = s.held;
    canHold = s.canHold;
    queue = s.queue;
    lines = s.lines;
    pieces = s.pieces;
    score = s.score;
    b2b = s.b2b;
    combo = s.combo;
    nextFromBag.load(s.bag);
    spin = null;
    over = false;
    overEl.hidden = true;
    piece = E.spawn(s.type);
    softened = false;
    follow();
    undoReadyAt = performance.now() + UNDO_COOLDOWN_MS;
    updateUndo();
    draw();
  }

  function updateUndo() {
    clearInterval(undoTimer);
    const wait = Math.ceil((undoReadyAt - performance.now()) / 1000);
    undoBtn.disabled = !undoStack.length || wait > 0;
    undoBtn.textContent = wait > 0 ? 'Undo ' + wait : 'Undo';
    if (wait > 0) undoTimer = setInterval(updateUndo, 250);
  }

  function gameOver() {
    clockRun(false);
    over = true;
    overEl.hidden = false;
  }

  function enter(type) {
    spin = null;
    softened = false;
    piece = E.spawn(type);
    if (E.collides(board, piece)) gameOver();
  }

  function nextPiece() {
    canHold = true;
    enter(queue.shift());
    queue.push(nextFromBag());
    follow();   // a finger still down carries over to the new piece
    draw();
  }

  // 'T' or 'T-MINI' for a T-spin, the piece letter for another piece that
  // rotated in and is stuck there, or null. Judged before the piece locks.
  function classifySpin(target) {
    if (!spin || target.type === 'O' || spin.rot !== target.rot ||
        spin.x !== target.x || spin.y !== target.y) return null;
    if (target.type === 'T') {
      const solid = (x, y) => x < 0 || x >= E.W || y >= E.H || board[y][x] !== null;
      // Corners in the order top-left, top-right, bottom-left, bottom-right.
      const corner = [[0, 0], [2, 0], [0, 2], [2, 2]].map(([cx, cy]) => solid(target.x + cx, target.y + cy));
      if (corner.filter(Boolean).length < 3) return null;
      const front = [[0, 1], [1, 3], [2, 3], [0, 2]][target.rot];   // the corners the T points at
      const full = front.every(i => corner[i]) || (spin.turn !== 2 && spin.kick === 4);
      return full ? 'T' : 'T-MINI';
    }
    const stuck = [[-1, 0], [1, 0], [0, -1]].every(([dx, dy]) =>
      E.collides(board, { ...target, x: target.x + dx, y: target.y + dy }));
    return stuck ? target.type : null;
  }

  function celebrate(target, kind, result, hit) {
    const now = performance.now();
    const label = [];
    if (hit.b2b > 0) label.push(hit.b2b > 1 ? 'B2B ×' + hit.b2b : 'B2B');
    if (kind) label.push(kind === 'T' ? 'T-SPIN' : kind === 'T-MINI' ? 'T-SPIN MINI' : kind + '-SPIN');
    if (result.cleared) label.push(CLEAR_NAMES[result.cleared]);
    const perfect = hit.perfect;
    if (perfect) label.push('PERFECT CLEAR');
    if (hit.combo > 0) label.push(hit.combo + ' COMBO');
    if (hit.surge) label.push('SURGE ' + hit.surge);
    if (hit.sent) label.push('+' + hit.sent);
    if (label.length) {
      const color = perfect ? '#f7d308' : kind ? COLORS[target.type] : '#e8ebf5';
      effects.push({ kind: 'text', lines: label, color, t0: now });
    }
    // Explosions burst out of the cleared rows in the colors of their blocks.
    const count = BURSTS[result.cleared] * (kind === 'T' || kind === 'T-MINI' ? 2 : 1);
    for (let i = 0; i < count; i++) {
      const row = result.rows[Math.floor(Math.random() * result.rows.length)];
      const col = Math.floor(Math.random() * E.W);
      effects.push({
        kind: 'burst',
        sheet: Math.floor(Math.random() * 10),
        col: col + 0.5,
        row: row.y - (E.H - SHOWN_ROWS) + 0.5,
        color: COLORS[row.cells[col]],
        scale: 6 + Math.random() * 2,
        t0: now + Math.random() * BURST_SPREAD_MS,
      });
    }
    if (effects.length) animate();
  }

  function animate() {
    if (animating) return;
    animating = true;
    const tick = () => {
      const now = performance.now();
      effects = effects.filter(f => now < f.t0 + (f.kind === 'text' ? TEXT_MS : BURST_MS));
      draw();
      if (effects.length || (bounceT0 !== null && now < bounceT0 + BOUNCE_MS)) requestAnimationFrame(tick);
      else animating = false;
    };
    requestAnimationFrame(tick);
  }

  // Lines sent by a placement, updating the back-to-back and combo chains.
  // Quads and spins that clear are 'difficult' and chain back-to-back.
  // Spins by pieces other than T score as minis (all-spin). Any other clear
  // breaks the chain, and a chain of SURGE_MIN or more then surges: it
  // sends its length on top. A placement that clears nothing leaves it alone.
  function attack(kind, result) {
    const n = result.cleared;
    if (!n) {
      combo = -1;
      return { sent: 0, b2b: 0, combo: 0, surge: 0, perfect: false };
    }
    const table = kind === 'T' ? ATTACK.T : kind ? ATTACK['T-MINI'] : ATTACK.clear;
    let sent = table[n] !== undefined ? table[n] : ATTACK.clear[n];
    let surge = 0;
    if (kind || n === 4) {
      b2b++;
      if (b2b > 0) sent += B2B_ATTACK;
    } else {
      if (b2b >= SURGE_MIN) surge = b2b;
      b2b = -1;
    }
    sent += surge;
    combo++;
    sent += COMBO_ATTACK[Math.min(combo, COMBO_ATTACK.length - 1)];
    const perfect = board.every(row => row.every(c => c === null));
    if (perfect) sent += PERFECT_ATTACK;
    return { sent, b2b: Math.max(b2b, 0), combo, surge, perfect };
  }

  function lockPiece(target) {
    snapshot(target.type);
    const kind = classifySpin(target);
    const result = E.lock(board, target);
    lines += result.cleared;
    pieces++;
    const hit = attack(kind, result);
    score += hit.sent;
    if (kind || result.cleared) celebrate(target, kind, result, hit);
    if (result.cleared && settings.hapticClear) buzz('Clear', result.cleared);
    else buzz('Place');
    if (settings.bounce && settings.bounceAmount > 0) {
      bounceT0 = performance.now();
      animate();
    }
    if (result.lockOut) {
      piece = null;
      gameOver();
      draw();
    } else {
      nextPiece();
    }
  }

  function hold() {
    if (!canHold) return false;
    const type = piece.type;
    if (held) {
      enter(held);
    } else {
      enter(queue.shift());
      queue.push(nextFromBag());
    }
    held = type;
    canHold = false;
    return true;
  }

  // Gravity: the piece falls, and locks where it lands after a short rest.
  // A finger held as well as the one on the board soft drops: the piece falls
  // at the soft drop speed, and its lock delay grows for the rest of its life.
  let lastTick = performance.now();
  let fall = 0;
  let restSince = null;
  let restKey = '';

  function gravityTick() {
    const now = performance.now();
    const dt = Math.min(now - lastTick, 100);
    lastTick = now;
    const soft = softDropping();
    if (soft) softened = true;
    if ((!settings.gravity && !soft) || over || menuOpen || !piece) {
      fall = 0;
      restSince = null;
      return;
    }
    clockRun(true);   // the piece is falling, so the clock runs
    const speed = Math.max(soft ? settings.softSpeed : 0, settings.gravity ? settings.speed : 0);
    fall += (dt / 1000) * speed;
    let fell = false;
    while (fall >= 1) {
      fall -= 1;
      const next = { ...piece, y: piece.y + 1 };
      if (E.collides(board, next)) { fall = 0; break; }
      piece = next;
      fell = true;
    }
    const resting = settings.gravity && E.collides(board, { ...piece, y: piece.y + 1 });   // no gravity: no locking
    const key = piece.x + ',' + piece.y + ',' + piece.rot;
    if (!resting) {
      restSince = null;
      restKey = key;
    } else if (restSince === null || key !== restKey) {
      restSince = now;   // landed, or moved while resting: the timer starts over
      restKey = key;
    } else if (now - restSince >= LOCK_DELAY_MS * (softened ? SOFT_LOCK_FACTOR : 1)) {
      restSince = null;
      lockPiece(piece);
      return;
    }
    if (fell) draw();
  }

  setInterval(gravityTick, 50);

  // Back to the top, keeping the rotation.
  function respawn() {
    spin = null;
    const fresh = E.spawn(piece.type);
    piece = E.rotate(board, fresh, piece.rot) || fresh;
  }

  function act(name) {
    if (over) return;
    if (name === 'hold') {
      if (!hold()) return;
    } else {
      const turn = { cw: 1, ccw: 3, flip: 2 }[name];
      const turned = E.rotate(board, piece, turn);
      if (!turned) return;
      piece = turned;
      spin = { x: turned.x, y: turned.y, rot: turned.rot, kick: turned.kick, turn };
      buzz('Move');
    }
    follow();
    flash = { name, until: performance.now() + 250 };
    setTimeout(draw, 260);
    draw();
  }

  // ---- cursor ----

  // Everything from the top of the field down. Above it is the cancel zone.
  function inPlay(x, y) {
    return y >= view.y + (SHOWN_ROWS - (E.H - E.HIDDEN)) * view.cell && x >= 0 && x <= view.w && y <= view.h;
  }

  // Top-left pixel of the floating piece's occupied cells, and their extent.
  function floating() {
    const cells = E.CELLS[piece.type][piece.rot];
    const { min, width } = E.extent(piece.type, piece.rot);
    const ys = cells.map(c => c[1]);
    const minY = Math.min(...ys);
    const height = Math.max(...ys) - minY + 1;
    return {
      left: cursor.x - (width * view.cell) / 2,
      top: cursor.y - LIFT_CELLS * view.cell - (height * view.cell) / 2,
      min,
      minY,
    };
  }

  // The floating piece rounded to the grid, as piece coordinates.
  function snapped() {
    const f = floating();
    const column = Math.round((f.left - view.x) / view.cell);
    const row = Math.round((f.top - view.y) / view.cell) + (E.H - SHOWN_ROWS);
    return { column, x: column - f.min, y: row - f.minY };
  }

  // Where the piece ends up if the finger lifts now, or null.
  function planned() {
    if (over || !cursor) return null;
    if (!inPlay(cursor.x, cursor.y)) return null;
    return E.drop(board, piece);
  }

  // The physical piece tracks the finger sideways only; it falls by itself.
  function follow() {
    if (!cursor || over || !piece || !inPlay(cursor.x, cursor.y)) return;
    const before = piece.x;
    piece = E.shiftTo(board, piece, snapped().column);
    if (piece.x !== before) buzz('Move');
  }

  // Soft drop: the board is held, and so is another finger that has not swiped.
  function softDropping() {
    if (!cursor || !inPlay(cursor.x, cursor.y)) return false;
    for (const s of swipes.values()) if (!s.done) return true;
    return false;
  }

  function startCursor(id, x, y) {
    clockRun(true);
    cursor = { id, x, y, trail: [{ t: performance.now(), x, y }] };
    follow();
    draw();
  }

  function moveCursor(x, y) {
    const wasIn = inPlay(cursor.x, cursor.y);
    cursor.x = x;
    cursor.y = y;
    // Recent positions, for the release guard; the oldest kept is from before the window.
    const now = performance.now();
    cursor.trail.push({ t: now, x, y });
    while (cursor.trail.length > 1 && cursor.trail[1].t < now - TRAIL_MS) cursor.trail.shift();
    // Leaving the play area cancels and puts the piece back at the top.
    if (wasIn && !inPlay(x, y)) respawn();
    follow();
    draw();
  }

  // A finger often slides a little as it lifts off. On release, go back to
  // where the finger was settings.slipGuard ms ago, so that slide can't move
  // the drop. Releasing above the field still cancels.
  function releaseCursor(x, y) {
    moveCursor(x, y);
    const cut = performance.now() - settings.slipGuard;
    if (settings.slipGuard > 0 && inPlay(cursor.x, cursor.y)) {
      let at = cursor.trail[0];
      for (const s of cursor.trail) {
        if (s.t > cut) break;
        at = s;
      }
      if (inPlay(at.x, at.y)) {
        cursor.x = at.x;
        cursor.y = at.y;
        follow();
      }
    }
    endCursor(true);
  }

  function endCursor(commit) {
    const target = commit ? planned() : null;
    cursor = null;
    if (target) lockPiece(target);
    draw();
  }

  // ---- input ----

  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  // The first finger on the board steers. Any other finger swipes, or held
  // down without swiping, soft drops; a third finger can swipe meanwhile.
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (menuOpen) return toggleMenu(false);
    if (over) return;
    const [x, y] = point(e);
    if (!cursor) {
      if (!inPlay(x, y)) return;
      startCursor(e.pointerId, x, y);
    } else {
      swipes.set(e.pointerId, { x, y, done: false });
      draw();
    }
    canvas.setPointerCapture(e.pointerId);
  });

  function swipeMove(swipe, x, y) {
    const dx = x - swipe.x, dy = y - swipe.y;
    if (swipe.done || Math.hypot(dx, dy) < SWIPE_PX) return;
    swipe.done = true;   // one action per touch, fired without waiting for release; ends its soft drop
    if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? 'cw' : 'ccw');
    else act(dy > 0 ? 'flip' : 'hold');
  }

  canvas.addEventListener('pointermove', e => {
    const swipe = swipes.get(e.pointerId);
    if (swipe) swipeMove(swipe, ...point(e));
    else if (cursor && e.pointerId === cursor.id) moveCursor(...point(e));
  });

  canvas.addEventListener('pointerup', e => {
    const swipe = swipes.get(e.pointerId);
    if (swipe) {
      swipeMove(swipe, ...point(e));
      swipes.delete(e.pointerId);
      draw();
    } else if (cursor && e.pointerId === cursor.id) {
      releaseCursor(...point(e));
    }
  });

  canvas.addEventListener('pointercancel', e => {
    if (swipes.delete(e.pointerId)) draw();
    else if (cursor && e.pointerId === cursor.id) {
      respawn();
      endCursor(false);
    }
  });

  document.addEventListener('contextmenu', e => e.preventDefault());
  // iOS ignores the CSS opt-outs for its text magnifier; cancelling the touch
  // events stops it. Pointer events still fire.
  for (const type of ['touchstart', 'touchmove', 'touchend']) {
    canvas.addEventListener(type, e => e.preventDefault(), { passive: false });
  }
  document.getElementById('restart').addEventListener('click', () => {
    toggleMenu(false);
    reset();
  });
  undoBtn.addEventListener('click', undo);
  overEl.addEventListener('click', reset);

  // ---- drawing ----

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
    canvas.style.width = box.width + 'px';
    canvas.style.height = box.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const rows = SHOWN_ROWS + MARGIN_ROWS;
    const cell = Math.floor(Math.min((box.width - 2 * SIDE_PX) / E.W, box.height / rows));
    view = {
      w: box.width,
      h: box.height,
      cell,
      x: Math.floor((box.width - cell * E.W) / 2),
      y: Math.floor((box.height - cell * rows) / 2),
    };
    // Under the score, back-to-back, PPS and pieces counts.
    const width = Math.max(40, view.x - 8);
    undoBtn.style.width = width + 'px';
    undoBtn.style.left = Math.floor((view.x - width) / 2) + 'px';
    undoBtn.style.top = '256px';
    draw();
  }

  function square(px, py, size, color) {
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  }

  // Calls paint(px, py) for each cell of a piece that is on screen.
  function eachCell(p, paint) {
    const { cell, x, y } = view;
    for (const [cx, cy] of E.CELLS[p.type][p.rot]) {
      const row = p.y + cy - (E.H - SHOWN_ROWS);
      if (row >= 0) paint(x + (p.x + cx) * cell, y + row * cell);
    }
  }

  function drawPreview(type, cx, top, size, alpha) {
    const cells = E.CELLS[type][0];
    const { min, width } = E.extent(type, 0);
    const minY = Math.min(...cells.map(c => c[1]));
    ctx.globalAlpha = alpha;
    for (const [px, py] of cells) {
      square(cx - (width * size) / 2 + (px - min) * size, top + (py - minY) * size, size, COLORS[type]);
    }
    ctx.globalAlpha = 1;
  }

  function text(str, x, y, color, font) {
    ctx.fillStyle = color || '#8a93ad';
    ctx.font = font || '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  // Hold and counts left of the board, next queue right of it.
  function drawSides() {
    const { w, x } = view;
    const left = x / 2, right = w - x / 2;
    const size = Math.min(12, Math.floor((x - 6) / 4));
    text('HOLD', left, 14);
    if (held) drawPreview(held, left, 28, size, canHold ? 1 : 0.35);
    // The back-to-back streak turns gold once breaking it would surge.
    const streak = Math.max(b2b, 0);
    [
      ['SCORE', score],
      ['B2B', '×' + streak, streak >= SURGE_MIN ? '#f7d308' : streak > 0 ? '#e8ebf5' : '#5f6884'],
      ['PPS', pps().toFixed(2)],
      ['PIECES', pieces],
    ].forEach(([name, value, color], i) => {
      text(name, left, 82 + i * 46);
      text(String(value), left, 100 + i * 46, color || '#e8ebf5', '600 18px system-ui, sans-serif');
    });
    text('NEXT', right, 56);
    queue.forEach((type, i) => drawPreview(type, right, 72 + i * size * 3.2, size, 1));
  }

  function drawHint() {
    const { w, cell, y } = view;
    const top = y + SHOWN_ROWS * cell;
    const lit = flash && performance.now() < flash.until ? flash.name : null;
    const names = { cw: 'cw →', ccw: '← ccw', flip: '180°', hold: 'hold' };
    const first = lit ? names[lit]
      : cursor ? '2nd finger: ←→ rotate · ↓ 180 · ↑ hold'
      : 'hold the board to place';
    const second = cursor ? 'hold: soft drop · drag to top: cancel' : 'release to drop';
    text(first, w / 2, top + cell * 0.5, lit ? '#fff' : '#8a93ad');
    text(second, w / 2, top + cell * 0.5 + 15, '#5f6884');
  }

  function drawBoard() {
    const { cell, x, y } = view;
    const buffer = SHOWN_ROWS - (E.H - E.HIDDEN);
    ctx.fillStyle = '#161a26';
    ctx.fillRect(x, y + buffer * cell, E.W * cell, (SHOWN_ROWS - buffer) * cell);
    ctx.strokeStyle = '#252b3d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= E.W; i++) {
      ctx.moveTo(x + i * cell + 0.5, y + buffer * cell);
      ctx.lineTo(x + i * cell + 0.5, y + SHOWN_ROWS * cell);
    }
    for (let j = buffer; j <= SHOWN_ROWS; j++) {
      ctx.moveTo(x, y + j * cell + 0.5);
      ctx.lineTo(x + E.W * cell, y + j * cell + 0.5);
    }
    ctx.stroke();
    for (let row = 0; row < SHOWN_ROWS; row++) {
      board[E.H - SHOWN_ROWS + row].forEach((type, col) => {
        if (type) square(x + col * cell, y + row * cell, cell, COLORS[type]);
      });
    }
  }

  function draw() {
    if (!view) return;
    const { w, h, cell } = view;
    ctx.clearRect(0, 0, w, h);
    drawSides();
    ctx.save();
    ctx.translate(0, bounceOffset());
    drawBoard();
    if (piece) drawPieces();
    drawEffects();
    ctx.restore();
    drawHint();
  }

  // Down quickly, back up smoothly.
  function bounceOffset(now = performance.now()) {
    if (bounceT0 === null) return 0;
    const t = (now - bounceT0) / BOUNCE_MS;
    if (t >= 1) return 0;
    const ease = t < 0.35 ? Math.sin((t / 0.35) * (Math.PI / 2)) : (1 + Math.cos((Math.PI * (t - 0.35)) / 0.65)) / 2;
    return ease * (settings.bounceAmount / 100) * BOUNCE_ROWS * view.cell;
  }

  const atlas = new Image();
  atlas.addEventListener('load', draw);
  atlas.src = 'assets/explosions.png';
  const FRAME = 150;   // pixels per frame in the atlas: ten frames across, ten animations down
  const tint = document.createElement('canvas');
  tint.width = tint.height = FRAME;
  const tintCtx = tint.getContext('2d');

  function drawEffects() {
    const now = performance.now();
    const { cell, x, y } = view;
    for (const f of effects) {
      const age = now - f.t0;
      if (age < 0) continue;
      if (f.kind === 'burst') {
        if (!atlas.complete || !atlas.naturalWidth) continue;
        const frame = Math.min(9, Math.floor(age / (BURST_MS / 10)));
        // The animation is a shape, so fill it with the block color.
        tintCtx.globalCompositeOperation = 'source-over';
        tintCtx.clearRect(0, 0, FRAME, FRAME);
        tintCtx.drawImage(atlas, frame * FRAME, f.sheet * FRAME, FRAME, FRAME, 0, 0, FRAME, FRAME);
        tintCtx.globalCompositeOperation = 'source-in';
        tintCtx.fillStyle = f.color;
        tintCtx.fillRect(0, 0, FRAME, FRAME);
        const size = cell * f.scale;
        ctx.drawImage(tint, x + f.col * cell - size / 2, y + f.row * cell - size / 2, size, size);
      } else {
        // Across the top of the board, rising and fading.
        const t = age / TEXT_MS;
        const lift = (1 - (1 - t) * (1 - t)) * cell * 2.5;
        ctx.globalAlpha = t < 0.2 ? 1 : 1 - (t - 0.2) / 0.8;
        const width = cell * E.W * 0.92;
        let size = Math.min(34, cell * 1.3);
        ctx.font = `800 ${size}px system-ui, sans-serif`;
        const widest = Math.max(...f.lines.map(l => ctx.measureText(l).width));
        size = Math.min(size, size * width / widest);
        ctx.font = `800 ${size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        f.lines.forEach((line, i) => {
          const ty = y + 4.5 * cell - lift + i * size * 1.15;
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#0d0f17';
          ctx.strokeText(line, x + (E.W * cell) / 2, ty);
          ctx.fillStyle = f.color;
          ctx.fillText(line, x + (E.W * cell) / 2, ty);
        });
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawPieces() {
    const { cell } = view;

    // Standard ghost: where the physical piece would land from where it is.
    const shadow = E.drop(board, piece);
    eachCell(shadow, (px, py) => {
      ctx.strokeStyle = COLORS[shadow.type];
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, cell - 6, cell - 6);
    });

    // Physical piece: dimmed while only the ghosts are being steered.
    const soft = softDropping();
    ctx.globalAlpha = cursor && !soft ? 0.25 : 1;
    eachCell(piece, (px, py) => square(px, py, cell, COLORS[piece.type]));
    ctx.globalAlpha = 1;

    // Future ghost: on the grid, where the piece will end up.
    const target = planned();
    if (target) {
      eachCell(target, (px, py) => {
        square(px, py, cell, COLORS[target.type] + '44');
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 2, cell - 4, cell - 4);
      });
    }

    // Floating ghost: follows the finger, off the grid.
    if (cursor && !over) {
      if (inPlay(cursor.x, cursor.y)) {
        const f = floating();
        ctx.globalAlpha = soft ? 0.4 : 0.65;
        for (const [cx, cy] of E.CELLS[piece.type][piece.rot]) {
          square(f.left + (cx - f.min) * cell, f.top + (cy - f.minY) * cell, cell, COLORS[piece.type]);
        }
        ctx.globalAlpha = 1;
        if (soft) text('SOFT DROP', view.x + (E.W * cell) / 2, view.y + 3 * cell, '#fff', '700 13px system-ui, sans-serif');
      } else {
        text('release to cancel', view.x + (E.W * cell) / 2, view.y + 3 * cell, '#ef6b6b', '600 14px system-ui, sans-serif');
      }
    }
  }

  new ResizeObserver(resize).observe(canvas.parentElement);
  reset();
  resize();

  // For poking at the game from the console and from tests.
  window.flicktris = {
    get state() { return { board, piece, queue, held, lines, pieces, score, b2b, combo, over }; },
    pps,
    playMs,
    get view() { return view; },
    planned,
    attack,
    reset,
    undo,
    get effects() { return effects; },
    settings,
    bounceOffset,
    bag: () => nextFromBag.save(),
    cool: () => { undoReadyAt = 0; updateUndo(); },   // skips the wait, for tests
  };
})();
