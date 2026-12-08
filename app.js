(function () {
  'use strict';
  const E = window.Engine;

  const KEYS = 9;
  const FLICK_PX = 22;        // movement needed to count as a flick
  const LONG_PRESS_MS = 400;  // reaches column 10 with a vertical I
  const SHOWN_ROWS = 22;      // 20 visible plus 2 spawn rows
  const PREVIEWS = 5;
  const LABEL_PX = 18;        // room under the board for column numbers

  const COLORS = {
    I: '#31c7ef', O: '#f7d308', T: '#ad4d9c', S: '#42b642',
    Z: '#ef2029', J: '#4d6dd6', L: '#ef7921',
  };
  const TURNS = { tap: 0, right: 1, left: 3, down: 2 };
  const NAMES = { tap: 'drop', right: '↻ cw', left: '↺ ccw', down: '180°', up: 'cancel' };

  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d');
  const keysEl = document.getElementById('keys');
  const hintEl = document.getElementById('hint');
  const overEl = document.getElementById('over');
  const softBtn = document.getElementById('soft');
  const numbersBtn = document.getElementById('numbers');

  let board, nextFromBag, queue, piece, lines, pieces, startTime, over;
  let soft = false;   // soft-drop mode: pieces stay live until tapped again
  let live = false;   // current piece has been soft dropped
  let press = null;   // active pointer on a key
  let numbers = true; // column numbers under the board
  try { numbers = localStorage.getItem('flicktris.numbers') !== 'off'; } catch (e) { /* storage blocked */ }

  function reset() {
    board = E.emptyBoard();
    nextFromBag = E.makeBag();
    queue = Array.from({ length: PREVIEWS }, nextFromBag);
    lines = 0;
    pieces = 0;
    startTime = null;
    over = false;
    overEl.hidden = true;
    endPress();
    nextPiece();
  }

  function nextPiece() {
    const p = E.spawn(queue.shift());
    queue.push(nextFromBag());
    live = false;
    piece = p;
    if (E.collides(board, p)) gameOver();
    draw();
  }

  function gameOver() {
    over = true;
    overEl.hidden = false;
  }

  function lockPiece(p) {
    const result = E.lock(board, p);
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

  // ---- gestures ----

  function gestureOf(dx, dy) {
    if (Math.hypot(dx, dy) < FLICK_PX) return 'tap';
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }

  // The placement the current press would make, or null (cancel / impossible).
  function planned() {
    if (!press || over || press.gesture === 'up') return null;
    const turn = TURNS[press.gesture];
    const rotated = E.rotate(board, piece, turn);
    if (!rotated) return null;
    let column = press.column;
    if (press.long && column === KEYS - 1 && E.extent(rotated.type, rotated.rot).width === 1) {
      column = E.W - 1;
    }
    // A live piece rotates in place; a tap or flick does not also move it.
    if (live && turn !== 0) return E.drop(board, rotated);
    return E.drop(board, E.shiftTo(board, rotated, column));
  }

  function commit() {
    const target = planned();
    if (!target) return;
    if (startTime === null) startTime = performance.now();
    if (!soft) return lockPiece(target);
    // Soft mode: a tap that would not move a live piece locks it.
    const stays = live && press.gesture === 'tap' && target.x === piece.x && target.y === piece.y;
    if (stays) return lockPiece(piece);
    piece = target;
    live = true;
  }

  function updateHint() {
    if (!press) {
      hintEl.textContent = soft
        ? 'soft: flick rotates in place · tap own column to lock'
        : 'tap drop · ←→ rotate · ↓ 180 · ↑ cancel';
      return;
    }
    hintEl.textContent = NAMES[press.gesture];
  }

  function endPress() {
    if (press) {
      clearTimeout(press.timer);
      press.el.classList.remove('active', 'cancel');
      press = null;
    }
    updateHint();
  }

  function onDown(e, el, column) {
    e.preventDefault();
    if (press || over) return;
    el.setPointerCapture(e.pointerId);
    press = { id: e.pointerId, el, column, x: e.clientX, y: e.clientY, gesture: 'tap', long: false };
    press.timer = setTimeout(() => {
      if (press) { press.long = true; draw(); }
    }, LONG_PRESS_MS);
    el.classList.add('active');
    updateHint();
    draw();
  }

  function onMove(e) {
    if (!press || e.pointerId !== press.id) return;
    const gesture = gestureOf(e.clientX - press.x, e.clientY - press.y);
    if (gesture === press.gesture) return;
    press.gesture = gesture;
    press.el.classList.toggle('cancel', gesture === 'up');
    updateHint();
    draw();
  }

  function onUp(e) {
    if (!press || e.pointerId !== press.id) return;
    onMove(e);
    commit();
    endPress();
    draw();
  }

  function onCancel(e) {
    if (!press || e.pointerId !== press.id) return;
    endPress();
    draw();
  }

  for (let i = 0; i < KEYS; i++) {
    const el = document.createElement('div');
    el.className = 'key';
    el.textContent = i + 1;
    el.style.gridColumn = `${i + 1} / span 2`;
    el.style.gridRow = (i % 2) + 1;
    el.addEventListener('pointerdown', e => onDown(e, el, i));
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    keysEl.appendChild(el);
  }

  document.addEventListener('contextmenu', e => e.preventDefault());
  document.getElementById('restart').addEventListener('click', reset);
  overEl.addEventListener('click', reset);
  softBtn.addEventListener('click', () => {
    soft = !soft;
    softBtn.setAttribute('aria-pressed', soft);
    // Leaving soft mode with a piece resting: put it back at spawn.
    if (!soft && live) { piece = E.spawn(piece.type); live = false; }
    updateHint();
    draw();
  });

  numbersBtn.setAttribute('aria-pressed', numbers);
  numbersBtn.addEventListener('click', () => {
    numbers = !numbers;
    numbersBtn.setAttribute('aria-pressed', numbers);
    try { localStorage.setItem('flicktris.numbers', numbers ? 'on' : 'off'); } catch (e) { /* storage blocked */ }
    draw();
  });

  // ---- drawing ----

  let view;

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(box.width * dpr);
    canvas.height = Math.round(box.height * dpr);
    canvas.style.width = box.width + 'px';
    canvas.style.height = box.height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Leave at least 64px on each side of the board for stats and previews.
    const cell = Math.floor(Math.min((box.height - 8 - LABEL_PX) / SHOWN_ROWS, (box.width - 128) / E.W));
    view = {
      w: box.width,
      h: box.height,
      cell,
      x: Math.floor((box.width - cell * E.W) / 2),
      y: Math.floor((box.height - cell * SHOWN_ROWS - LABEL_PX) / 2),
    };
    draw();
  }

  function square(px, py, size, color) {
    ctx.fillStyle = color;
    ctx.fillRect(px + 1, py + 1, size - 2, size - 2);
  }

  function drawPiece(p, style) {
    const { cell, x, y } = view;
    for (const [cx, cy] of E.CELLS[p.type][p.rot]) {
      const row = p.y + cy - (E.H - SHOWN_ROWS);
      if (row < 0) continue;
      const px = x + (p.x + cx) * cell;
      const py = y + row * cell;
      if (style === 'ghost') {
        ctx.fillStyle = COLORS[p.type] + '55';
        ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 2, cell - 4, cell - 4);
      } else {
        square(px, py, cell, COLORS[p.type]);
      }
    }
  }

  function drawPreview(type, cx, top, size) {
    const cells = E.CELLS[type][0];
    const { min, width } = E.extent(type, 0);
    const minY = Math.min(...cells.map(c => c[1]));
    for (const [px, py] of cells) {
      square(cx - (width * size) / 2 + (px - min) * size, top + (py - minY) * size, size, COLORS[type]);
    }
  }

  function draw() {
    if (!view) return;
    const { w, h, cell, x, y } = view;
    const bufferRows = SHOWN_ROWS - (E.H - E.HIDDEN);
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#161a26';
    ctx.fillRect(x, y + bufferRows * cell, E.W * cell, (E.H - E.HIDDEN) * cell);
    ctx.strokeStyle = '#252b3d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= E.W; i++) {
      ctx.moveTo(x + i * cell + 0.5, y + bufferRows * cell);
      ctx.lineTo(x + i * cell + 0.5, y + SHOWN_ROWS * cell);
    }
    for (let j = bufferRows; j <= SHOWN_ROWS; j++) {
      ctx.moveTo(x, y + j * cell + 0.5);
      ctx.lineTo(x + E.W * cell, y + j * cell + 0.5);
    }
    ctx.stroke();

    for (let row = 0; row < SHOWN_ROWS; row++) {
      board[E.H - SHOWN_ROWS + row].forEach((type, col) => {
        if (type) square(x + col * cell, y + row * cell, cell, COLORS[type]);
      });
    }

    const target = planned();
    if (piece) drawPiece(piece, 'solid');
    if (target) drawPiece(target, 'ghost');

    // Column numbers match the keys; "9+" is key 9 held (vertical I).
    if (numbers) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let col = 0; col < E.W; col++) {
        const active = press && Math.min(col, KEYS - 1) === press.column && col < KEYS;
        ctx.font = (active ? '700 ' : '') + '12px system-ui, sans-serif';
        ctx.fillStyle = active ? '#fff' : '#8a93ad';
        ctx.fillText(col < KEYS ? String(col + 1) : '9+', x + (col + 0.5) * cell, y + SHOWN_ROWS * cell + 4);
      }
    }

    // Next queue, right of the board.
    const right = x + E.W * cell;
    const rightMid = right + (w - right) / 2;
    const size = Math.min(14, Math.floor((w - right - 8) / 4));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#8a93ad';
    ctx.fillText('NEXT', rightMid, y + 8);
    queue.forEach((type, i) => drawPreview(type, rightMid, y + 28 + i * size * 3, size));

    // Stats, left of the board.
    const seconds = startTime === null ? 0 : (performance.now() - startTime) / 1000;
    const stats = [
      ['LINES', lines],
      ['PIECES', pieces],
      ['PPS', seconds > 0 ? (pieces / seconds).toFixed(2) : '0.00'],
    ];
    stats.forEach(([label, value], i) => {
      const top = y + h * 0.3 + i * 48;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = '#8a93ad';
      ctx.fillText(label, x / 2, top);
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillStyle = '#e8ebf5';
      ctx.fillText(String(value), x / 2, top + 15);
    });
  }

  new ResizeObserver(resize).observe(canvas.parentElement);
  reset();
  resize();
  setInterval(() => { if (!over && startTime !== null) draw(); }, 250);

  // For poking at the game from the console and from tests.
  window.flicktris = {
    get state() { return { board, piece, queue, lines, pieces, over, live, soft }; },
    planned,
    reset,
  };
})();
