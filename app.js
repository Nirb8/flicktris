// v2: a swipe pad on the right rotates; touching the board places or holds.
(function () {
  'use strict';
  const E = window.Engine;

  const SWIPE_PX = 22;       // movement that counts as a swipe on the pad
  const FLICK_MS = 300;      // a board press this short, moving up, means hold
  const FLICK_PX = 40;
  const PAD_TAP_MS = 400;    // longer than this is a resting thumb, not a tap
  const STEP_MS = 30;        // unity mode: one emulated key press per step
  const LIFT_CELLS = 2;      // floating piece sits this far above the finger
  const HUD_PX = 70;
  const SHOWN_ROWS = 22;     // 20 visible plus 2 spawn rows
  const MARGIN_ROWS = 3;     // touchable space under the board
  const PREVIEWS = 5;

  const COLORS = {
    I: '#31c7ef', O: '#f7d308', T: '#ad4d9c', S: '#42b642',
    Z: '#ef2029', J: '#4d6dd6', L: '#ef7921',
  };

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d');
  const overEl = document.getElementById('over');

  let board, nextFromBag, queue, piece, held, canHold, lines, pieces, over;
  let cursor = null;    // finger on the board
  let swipe = null;     // finger on the pad
  let flash = null;     // last pad action, shown briefly
  let view;

  // ---- game ----

  function reset() {
    clearInterval(cursor && cursor.timer);
    cursor = null;
    swipe = null;
    board = E.emptyBoard();
    nextFromBag = E.makeBag();
    queue = Array.from({ length: PREVIEWS }, nextFromBag);
    held = null;
    lines = 0;
    pieces = 0;
    over = false;
    overEl.hidden = true;
    nextPiece();
  }

  function gameOver() {
    over = true;
    overEl.hidden = false;
  }

  function enter(type) {
    piece = E.spawn(type);
    if (E.collides(board, piece)) gameOver();
  }

  function nextPiece() {
    canHold = true;
    enter(queue.shift());
    queue.push(nextFromBag());
    draw();
  }

  function lockPiece(target) {
    const result = E.lock(board, target);
    lines += result.cleared;
    pieces++;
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

  // Back to the top, keeping the rotation.
  function respawn() {
    const fresh = E.spawn(piece.type);
    piece = E.rotate(board, fresh, piece.rot) || fresh;
  }

  function act(name) {
    if (over) return;
    const turned = E.rotate(board, piece, { cw: 1, ccw: 3, flip: 2 }[name]);
    if (!turned) return;
    piece = turned;
    // Don't let tracking pull a kicked piece back out of its slot
    // until the finger moves again.
    if (cursor && cursor.unity) cursor.frozen = { x: cursor.x, y: cursor.y };
    follow();
    flash = { name, until: performance.now() + 250 };
    setTimeout(draw, 260);
    draw();
  }

  // ---- cursor ----

  function inPlay(x, y) {
    return x >= 0 && y >= HUD_PX && x < view.w - view.pad && y <= view.h;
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

  function tracking() {
    const goal = snapped();
    return E.reach(board, piece, goal.x, goal.y);
  }

  // Where the piece ends up if the finger lifts now, or null.
  function planned() {
    if (over || !cursor) return null;
    if (!inPlay(cursor.x, cursor.y)) return null;
    if (cursor.unity) return E.drop(board, cursor.frozen ? piece : tracking().goal);
    return E.drop(board, piece);
  }

  // Outside unity mode the physical piece tracks the finger sideways only.
  function follow() {
    if (!cursor || cursor.unity || over || !inPlay(cursor.x, cursor.y)) return;
    piece = E.shiftTo(board, piece, snapped().column);
  }

  function step() {
    if (!cursor || cursor.frozen || over || !inPlay(cursor.x, cursor.y)) return;
    const { path } = tracking();
    if (!path.length) return;
    piece = path[0];
    draw();
  }

  function startCursor(id, x, y) {
    cursor = { id, x, y, startX: x, startY: y, at: performance.now(), unity: false, frozen: null };
    follow();
    draw();
  }

  // Tapping the pad while the board is held switches unity mode.
  function toggleUnity() {
    if (!cursor || over) return;
    cursor.unity = !cursor.unity;
    cursor.frozen = null;
    clearInterval(cursor.timer);
    if (cursor.unity) {
      cursor.timer = setInterval(step, STEP_MS);
    } else {
      respawn();   // back to the top, then sideways to the finger again
      follow();
    }
    draw();
  }

  function moveCursor(x, y) {
    const wasIn = inPlay(cursor.x, cursor.y);
    cursor.x = x;
    cursor.y = y;
    const f = cursor.frozen;
    if (f && Math.hypot(x - f.x, y - f.y) > view.cell / 2) cursor.frozen = null;
    // Leaving the play area cancels and puts the piece back at the top.
    if (wasIn && !inPlay(x, y)) {
      respawn();
      cursor.frozen = null;
    }
    follow();
    draw();
  }

  function flickedUp() {
    const up = cursor.startY - cursor.y;
    return !cursor.unity && performance.now() - cursor.at < FLICK_MS &&
      up >= FLICK_PX && up > Math.abs(cursor.x - cursor.startX) * 1.5;
  }

  // A flick never drops, even when hold is already used up.
  function flickHold() {
    clearInterval(cursor.timer);
    cursor = null;
    if (!hold()) respawn();
    draw();
  }

  function endCursor(commit) {
    const target = commit ? planned() : null;
    clearInterval(cursor.timer);
    cursor = null;
    if (target) lockPiece(target);
    draw();
  }

  // ---- input ----

  function point(e) {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (over) return;
    const [x, y] = point(e);
    if (y < HUD_PX) return;
    if (x >= view.w - view.pad) {
      if (swipe) return;
      swipe = { id: e.pointerId, x, y, done: false, at: performance.now() };
    } else {
      if (cursor) return;
      startCursor(e.pointerId, x, y);
    }
    canvas.setPointerCapture(e.pointerId);
  });

  function swipeMove(x, y) {
    const dx = x - swipe.x, dy = y - swipe.y;
    if (swipe.done || Math.hypot(dx, dy) < SWIPE_PX) return;
    swipe.done = true;   // one action per touch, fired without waiting for release
    if (Math.abs(dx) > Math.abs(dy)) act(dx > 0 ? 'cw' : 'ccw');
    else if (dy > 0) act('flip');
  }

  canvas.addEventListener('pointermove', e => {
    if (swipe && e.pointerId === swipe.id) swipeMove(...point(e));
    else if (cursor && e.pointerId === cursor.id) moveCursor(...point(e));
  });

  canvas.addEventListener('pointerup', e => {
    if (swipe && e.pointerId === swipe.id) {
      swipeMove(...point(e));
      if (!swipe.done && performance.now() - swipe.at < PAD_TAP_MS) toggleUnity();
      swipe = null;
      draw();
    } else if (cursor && e.pointerId === cursor.id) {
      moveCursor(...point(e));
      if (flickedUp()) flickHold();
      else endCursor(true);
    }
  });

  canvas.addEventListener('pointercancel', e => {
    if (swipe && e.pointerId === swipe.id) swipe = null;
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
  document.getElementById('restart').addEventListener('click', reset);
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
    const pad = Math.round(Math.max(84, Math.min(130, box.width * 0.25)));
    const playW = box.width - pad;
    const playH = box.height - HUD_PX;
    const rows = SHOWN_ROWS + MARGIN_ROWS;
    const cell = Math.floor(Math.min((playW - 20) / E.W, playH / rows));
    view = {
      w: box.width,
      h: box.height,
      pad,
      cell,
      x: Math.floor((playW - cell * E.W) / 2),
      y: HUD_PX + Math.floor((playH - cell * rows) / 2),
    };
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

  function drawHud() {
    const { w, pad } = view;
    text('HOLD', pad / 2, 12);
    if (held) drawPreview(held, pad / 2, 28, 12, canHold ? 1 : 0.35);
    else text('flick ↑', pad / 2, 34, '#5f6884');
    const space = (w - pad - 46) / PREVIEWS;
    const size = Math.min(12, Math.floor(space / 4.5));
    text('NEXT', pad + space / 2, 12);
    queue.forEach((type, i) => drawPreview(type, pad + space * (i + 0.5), 28, size, 1));
  }

  function drawPad() {
    const { w, pad, h } = view;
    const centre = w - pad / 2;
    ctx.fillStyle = swipe ? '#1b2133' : '#131724';
    ctx.fillRect(w - pad + 2, HUD_PX, pad - 2, h - HUD_PX);
    const mid = HUD_PX + (h - HUD_PX) * 0.65;
    const lit = flash && performance.now() < flash.until ? flash.name : null;
    const label = (name, str, x, y) =>
      text(str, x, y, lit === name ? '#fff' : '#5f6884', (lit === name ? '700 ' : '') + '13px system-ui, sans-serif');
    label('ccw', '← ccw', centre, mid - 12);
    label('cw', 'cw →', centre, mid + 12);
    label('flip', '↓ 180', centre, mid + 60);
    if (cursor) {
      const on = cursor.unity;
      text(on ? 'UNITY ON' : 'tap: unity', centre, mid + 110, on ? '#fff' : '#8a93ad',
        (on ? '700 ' : '') + '13px system-ui, sans-serif');
    }
    [['LINES', lines], ['PIECES', pieces]].forEach(([name, value], i) => {
      text(name, centre, HUD_PX + 24 + i * 46);
      text(String(value), centre, HUD_PX + 42 + i * 46, '#e8ebf5', '600 18px system-ui, sans-serif');
    });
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
    drawHud();
    drawPad();
    drawBoard();
    if (!piece) return;

    // Standard ghost: where the physical piece would land from where it is.
    const shadow = E.drop(board, piece);
    eachCell(shadow, (px, py) => {
      ctx.strokeStyle = COLORS[shadow.type];
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, cell - 6, cell - 6);
    });

    // Physical piece: dimmed while only the ghosts are being steered.
    ctx.globalAlpha = cursor && !cursor.unity ? 0.25 : 1;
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
        ctx.globalAlpha = cursor.unity ? 0.4 : 0.65;
        for (const [cx, cy] of E.CELLS[piece.type][piece.rot]) {
          square(f.left + (cx - f.min) * cell, f.top + (cy - f.minY) * cell, cell, COLORS[piece.type]);
        }
        ctx.globalAlpha = 1;
        if (cursor.unity) text('UNITY', view.x + (E.W * cell) / 2, view.y + 3 * cell, '#fff', '700 13px system-ui, sans-serif');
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
    get state() { return { board, piece, queue, held, lines, pieces, over }; },
    get view() { return view; },
    planned,
    reset,
  };
})();
