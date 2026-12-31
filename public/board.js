// The one board both screens share: drawing, input and previews.
import { $, el } from './ui.js';

const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

function piecesFromFen(fen) {
  const map = {};
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const c of row) {
      if (c >= '1' && c <= '8') { f += Number(c); continue; }
      map['abcdefgh'[f++] + (8 - r)] = { color: c === c.toUpperCase() ? 'w' : 'b', type: c.toLowerCase() };
    }
  });
  return map;
}

/** Board part of a FEN after a move, to show it before the server has answered. */
export function applyMove(fen, uci) {
  const map = piecesFromFen(fen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const p = map[from];
  if (p.type === 'p' && from[0] !== to[0] && !map[to]) delete map[to[0] + from[1]];
  if (p.type === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) {
    const short = to[0] === 'g';
    map[(short ? 'f' : 'd') + from[1]] = map[(short ? 'h' : 'a') + from[1]];
    delete map[(short ? 'h' : 'a') + from[1]];
  }
  map[to] = uci[4] ? { color: p.color, type: uci[4] } : p;
  delete map[from];
  const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((r) => [...'abcdefgh'].map((f) => {
    const x = map[f + r];
    return x ? (x.color === 'w' ? x.type.toUpperCase() : x.type) : '1';
  }).join(''));
  return `${rows.join('/')} ${fen.split(' ').slice(1).join(' ')}`;
}

let view = { fen: '8/8/8/8/8/8/8/8 w', legal: [], flip: false, arrows: [], movable: false };
let previewing = null;
let selected = null;
let timer = null;
let onMove = () => {};

function draw() {
  const shown = previewing ?? view;
  const { flip } = view;
  const map = piecesFromFen(shown.fen);
  const files = flip ? 'hgfedcba' : 'abcdefgh';
  const ranks = flip ? '12345678' : '87654321';
  const targets = selected ? view.legal.filter((m) => m.startsWith(selected)).map((m) => m.slice(2, 4)) : [];
  const turn = shown.fen.split(' ')[1];
  const cells = [];
  for (const r of ranks) {
    for (const f of files) {
      const s = f + r;
      const p = map[s];
      const cls = ['sq'];
      if ((f.charCodeAt(0) - 97 + Number(r)) % 2 === 1) cls.push('dark');
      if (shown.last && (shown.last.slice(0, 2) === s || shown.last.slice(2, 4) === s)) cls.push('last');
      if (selected === s) cls.push('selected');
      if (targets.includes(s)) cls.push('target');
      if (shown.check && p?.type === 'k' && p.color === turn) cls.push('check');
      const cell = el('button', { className: cls.join(' '), ariaLabel: `${s} ${p ? p.color + p.type : ''}` });
      cell.dataset.square = s;
      if (p) cell.append(el('span', { className: `piece ${p.color}`, textContent: `${GLYPH[p.type]}︎`, draggable: true }));
      if (f === files[0]) cell.append(el('span', { className: 'coord rank', textContent: r }));
      if (r === ranks[7]) cell.append(el('span', { className: 'coord file', textContent: f }));
      cells.push(cell);
    }
  }
  $('board').replaceChildren(...cells);
  $('board-area').classList.toggle('previewing', !!previewing);
  drawArrows(shown.arrows ?? []);
}

function drawArrows(arrows) {
  const center = (s) => {
    const f = s.charCodeAt(0) - 97;
    const r = Number(s[1]) - 1;
    return view.flip ? [7.5 - f, r + 0.5] : [f + 0.5, 7.5 - r];
  };
  $('arrows').innerHTML = arrows.map(({ uci, color }) => {
    const [x1, y1] = center(uci.slice(0, 2));
    const [x2, y2] = center(uci.slice(2, 4));
    const a = Math.atan2(y2 - y1, x2 - x1);
    const p = (d, s) => `${x2 - d * Math.cos(a) + s * Math.sin(a)},${y2 - d * Math.sin(a) - s * Math.cos(a)}`;
    return `<g opacity=".8" fill="${color}" stroke="${color}">
      <line x1="${x1}" y1="${y1}" x2="${x2 - 0.3 * Math.cos(a)}" y2="${y2 - 0.3 * Math.sin(a)}" stroke-width=".14"/>
      <polygon points="${x2},${y2} ${p(0.4, 0.22)} ${p(0.4, -0.22)}" stroke="none"/></g>`;
  }).join('');
}

const stop = () => clearInterval(timer);

export const board = {
  set onMove(fn) { onMove = fn; },

  /** Replace the real position; drops any preview. */
  show(next) {
    stop();
    previewing = null;
    selected = null;
    $('promo').hidden = true;
    view = { arrows: [], legal: [], movable: false, flip: view.flip, check: false, last: null, ...next };
    draw();
  },

  update(changes) {
    view = { ...view, ...changes };
    draw();
  },

  preview(fen, uci, you) {
    stop();
    selected = null;
    previewing = { fen, last: uci, arrows: [{ uci, color: you ? '#4e9a2a' : '#c9302c' }] };
    draw();
  },

  playOut(steps, onStep) {
    let i = 0;
    const tick = () => {
      this.preview(steps[i].fen, steps[i].uci, steps[i].you);
      onStep(i);
      if (++i < steps.length) return;
      stop();
    };
    stop();
    tick();
    if (i < steps.length) {
      // preview() stops any timer, so each tick schedules the next one.
      const run = () => { timer = setTimeout(() => { tick(); if (i < steps.length) run(); }, 1100); };
      run();
    }
  },

  endPreview() {
    stop();
    previewing = null;
    draw();
  },
};

const canMove = () => view.movable && !previewing;
const hasMoves = (s) => view.legal.some((m) => m.startsWith(s));

function tryMove(from, to) {
  const options = view.legal.filter((m) => m.startsWith(from + to));
  if (!options.length) return false;
  if (options.length === 1) {
    selected = null;
    onMove(options[0]);
    return true;
  }
  const box = $('promo');
  box.replaceChildren(...['q', 'r', 'b', 'n'].map((t) => el('button', {
    className: 'piece',
    textContent: GLYPH[t],
    ariaLabel: `promote to ${t}`,
    onclick: () => { box.hidden = true; selected = null; onMove(from + to + t); },
  })));
  box.hidden = false;
  return true;
}

$('board').addEventListener('click', (e) => {
  const s = e.target.closest('.sq')?.dataset.square;
  if (!s) return;
  // A click on a previewed position goes back to the real one.
  if (previewing) return board.endPreview();
  if (!canMove()) return;
  $('promo').hidden = true;
  if (selected && tryMove(selected, s)) return;
  selected = selected !== s && hasMoves(s) ? s : null;
  draw();
});
$('board').addEventListener('dragstart', (e) => {
  const s = e.target.closest('.sq')?.dataset.square;
  if (!canMove() || !hasMoves(s)) return e.preventDefault();
  e.dataTransfer.setData('text/plain', s);
});
$('board').addEventListener('dragover', (e) => e.preventDefault());
$('board').addEventListener('drop', (e) => {
  e.preventDefault();
  const to = e.target.closest('.sq')?.dataset.square;
  const from = e.dataTransfer.getData('text/plain');
  if (to && from && canMove()) tryMove(from, to);
});
