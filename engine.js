// Game rules only (no DOM), so it also runs under Node.
(function (root) {
  'use strict';

  const W = 10;
  const H = 40;          // rows 20..39 are the visible field
  const HIDDEN = 20;
  const SPAWN_Y = 18;

  const SHAPES = {
    I: ['....', 'XXXX', '....', '....'],
    O: ['XX', 'XX'],
    T: ['.X.', 'XXX', '...'],
    S: ['.XX', 'XX.', '...'],
    Z: ['XX.', '.XX', '...'],
    J: ['X..', 'XXX', '...'],
    L: ['..X', 'XXX', '...'],
  };

  // CELLS[type][rotation] = [[x, y], ...] inside the bounding box, y down.
  // Rotation states: 0 spawn, 1 clockwise (R), 2 180, 3 counterclockwise (L).
  const CELLS = {};
  for (const [type, rows] of Object.entries(SHAPES)) {
    const n = rows.length;
    let cells = [];
    rows.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'X') cells.push([x, y]); }));
    CELLS[type] = [];
    for (let r = 0; r < 4; r++) {
      CELLS[type].push(cells);
      cells = cells.map(([x, y]) => [n - 1 - y, x]);
    }
  }

  // SRS wall kicks, written as published: +x right, +y UP.
  const KICKS_JLSTZ = {
    '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  };
  const KICKS_I = {
    '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  };
  // SRS has no 180 rotation; these are the SRS+ (TETR.IO) 180 kicks.
  const KICKS_180 = {
    '02': [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]],
    '20': [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]],
    '13': [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]],
    '31': [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]],
  };

  function emptyBoard() {
    return Array.from({ length: H }, () => Array(W).fill(null));
  }

  function collides(board, p) {
    return CELLS[p.type][p.rot].some(([cx, cy]) => {
      const x = p.x + cx, y = p.y + cy;
      return x < 0 || x >= W || y < 0 || y >= H || board[y][x] !== null;
    });
  }

  function spawn(type) {
    return { type, rot: 0, x: type === 'O' ? 4 : 3, y: SPAWN_Y };
  }

  // turn: 1 = clockwise, 3 = counterclockwise, 2 = 180. Returns null if every kick fails.
  function rotate(board, p, turn) {
    if (turn === 0) return p;
    const rot = (p.rot + turn) % 4;
    const key = '' + p.rot + rot;
    let kicks;
    if (p.type === 'O') kicks = [[0, 0]];
    else if (turn === 2) kicks = KICKS_180[key];
    else kicks = (p.type === 'I' ? KICKS_I : KICKS_JLSTZ)[key];
    for (let i = 0; i < kicks.length; i++) {
      const q = { type: p.type, rot, x: p.x + kicks[i][0], y: p.y - kicks[i][1], kick: i };
      if (!collides(board, q)) return q;
    }
    return null;
  }

  function extent(type, rot) {
    const xs = CELLS[type][rot].map(c => c[0]);
    const min = Math.min(...xs);
    return { min, width: Math.max(...xs) - min + 1 };
  }

  // Slide toward the x that puts the piece's leftmost cell in `column`,
  // stopping at the first obstruction.
  function shiftTo(board, p, column) {
    const { min, width } = extent(p.type, p.rot);
    const target = Math.max(0, Math.min(column, W - width)) - min;
    let q = p;
    while (q.x !== target) {
      const next = { ...q, x: q.x + Math.sign(target - q.x) };
      if (collides(board, next)) break;
      q = next;
    }
    return q;
  }

  function drop(board, p) {
    let q = p;
    while (!collides(board, { ...q, y: q.y + 1 })) q = { ...q, y: q.y + 1 };
    return q;
  }

  // Where a gesture would put the piece: rotate, slide to the column, drop.
  function plan(board, p, turn, column) {
    const rotated = rotate(board, p, turn);
    if (!rotated) return null;
    return drop(board, shiftTo(board, rotated, column));
  }

  // The position closest to (tx, ty) that left, right and down presses can
  // reach from p, and the presses (as successive positions) that get there.
  function reach(board, p, tx, ty) {
    const score = q => Math.abs(q.x - tx) * 1.5 + Math.abs(q.y - ty);
    const from = new Map([[p.x + ',' + p.y, null]]);
    const open = [p];
    let goal = p;
    for (let i = 0; i < open.length; i++) {   // breadth first, so ties take fewer presses
      const q = open[i];
      if (score(q) < score(goal)) goal = q;
      // Sideways before down: staying high keeps more places reachable.
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1]]) {
        const n = { ...q, x: q.x + dx, y: q.y + dy };
        const key = n.x + ',' + n.y;
        if (from.has(key) || collides(board, n)) continue;
        from.set(key, q);
        open.push(n);
      }
    }
    const path = [];
    for (let q = goal; q !== p; q = from.get(q.x + ',' + q.y)) path.unshift(q);
    return { goal, path };
  }

  // Writes the piece into the board and clears full rows.
  function lock(board, p) {
    let aboveField = true;
    for (const [cx, cy] of CELLS[p.type][p.rot]) {
      board[p.y + cy][p.x + cx] = p.type;
      if (p.y + cy >= HIDDEN) aboveField = false;
    }
    const rows = [];   // the cleared rows: their y before clearing, and their cells
    for (let y = H - 1; y >= 0; y--) {
      if (board[y].every(c => c !== null)) {
        rows.unshift({ y, cells: board[y].slice() });
        board.splice(y, 1);
      }
    }
    for (let i = 0; i < rows.length; i++) board.unshift(Array(W).fill(null));
    return { cleared: rows.length, rows, lockOut: aboveField };
  }

  // 7-bag: every run of seven dealt from a bag contains each piece once.
  function makeBag(random = Math.random) {
    let bag = [];
    function next() {
      if (!bag.length) {
        bag = Object.keys(SHAPES);
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
      }
      return bag.pop();
    }
    // Lets undo put the bag back exactly as it was.
    next.save = () => bag.slice();
    next.load = saved => { bag = saved.slice(); };
    return next;
  }

  const api = {
    W, H, HIDDEN, CELLS, KICKS_JLSTZ, KICKS_I, KICKS_180,
    emptyBoard, collides, spawn, rotate, extent, shiftTo, drop, plan, reach, lock, makeBag,
  };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Engine = api;
})(this);
