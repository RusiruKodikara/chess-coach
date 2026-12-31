// The board and coach panel. All chess knowledge lives on the server.
const $ = (id) => document.getElementById(id);
const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const HEADLINE = {
  best: 'Best move!', excellent: 'Excellent', good: 'Good move',
  inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder!',
};

const game = load() ?? { moves: [], me: 'w' };
let pos = null;        // position from the server
let advice = null;     // suggestions for my turn
let selected = null;
let pending = null;    // a bad move waiting for "take back" or "keep"
let busy = false;
let arrows = [];
let turnId = 0;        // bumped on every restart or take-back to drop late answers

function load() {
  try {
    const g = JSON.parse(localStorage.getItem('game'));
    return Array.isArray(g?.moves) ? g : null;
  } catch {
    return null;
  }
}
const save = () => localStorage.setItem('game', JSON.stringify(game));

async function api(path, data = {}) {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ opening: $('opening').value || undefined, ...data }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error);
  return json;
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}
const bullets = (items) => el('ul', {}, ...items.map((t) => el('li', { textContent: t })));

function card(id, ...children) {
  const node = $(id);
  node.hidden = !children.length;
  node.replaceChildren(...children);
  return node;
}

// ---- board ----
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

function drawBoard(fen = pos.fen, lastMove = game.moves.at(-1)) {
  const map = piecesFromFen(fen);
  const flip = game.me === 'b';
  const files = flip ? 'hgfedcba' : 'abcdefgh';
  const ranks = flip ? '12345678' : '87654321';
  const targets = selected ? pos.legal.filter((m) => m.startsWith(selected)).map((m) => m.slice(2, 4)) : [];
  const cells = [];
  for (const r of ranks) {
    for (const f of files) {
      const s = f + r;
      const p = map[s];
      const cls = ['sq'];
      if ((f.charCodeAt(0) - 97 + Number(r)) % 2 === 1) cls.push('dark');
      if (lastMove && (lastMove.slice(0, 2) === s || lastMove.slice(2, 4) === s)) cls.push('last');
      if (selected === s) cls.push('selected');
      if (targets.includes(s)) cls.push('target');
      if (pos.check && !pending && p?.type === 'k' && p.color === pos.turn) cls.push('check');
      const cell = el('button', { className: cls.join(' '), ariaLabel: `${s} ${p ? p.color + p.type : ''}` });
      cell.dataset.square = s;
      if (p) cell.append(el('span', { className: `piece ${p.color}`, textContent: GLYPH[p.type] + '︎', draggable: true }));
      if (f === files[0]) cell.append(el('span', { className: 'coord rank', textContent: r }));
      if (r === ranks[7]) cell.append(el('span', { className: 'coord file', textContent: f }));
      cells.push(cell);
    }
  }
  $('board').replaceChildren(...cells);
  drawArrows();
}

function drawArrows() {
  const flip = game.me === 'b';
  const center = (s) => {
    const f = s.charCodeAt(0) - 97;
    const r = Number(s[1]) - 1;
    return flip ? [7.5 - f, r + 0.5] : [f + 0.5, 7.5 - r];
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

// ---- panels ----
function drawMoves() {
  const h = pos.history;
  let text = '';
  for (let i = 0; i < h.length; i += 2) text += `${i / 2 + 1}. ${h[i]} ${h[i + 1] ?? ''}  `;
  $('moves').textContent = text;
  $('undo').disabled = !game.moves.length || (game.me === 'b' && game.moves.length < 2);
}

function drawEval(e) {
  if (!e) return;
  $('evalfill').style.height = `${e.white}%`;
  $('evalbar').classList.toggle('flipped', game.me === 'b');
  $('evaltext').textContent = `Score ${e.text} (+ favours White)`;
}

function drawHint(reveal = !$('think').checked) {
  if (!advice?.suggestions.length || pending) return card('hint');
  if (!reveal) {
    arrows = [];
    drawArrows();
    return card('hint', el('button', { textContent: 'Show me the best move', onclick: () => drawHint(true) }));
  }
  const [best, ...rest] = advice.suggestions;
  arrows = [{ uci: best.uci, color: '#4e9a2a' }];
  drawArrows();
  const others = rest.length && el('details', {}, el('summary', { textContent: 'Other ideas' }),
    ...rest.map((s) => el('div', {}, el('strong', { textContent: `${s.san} (${s.score})` }), bullets(s.why))));
  card('hint',
    el('h2', { textContent: `Best move: ${best.san}` }),
    bullets(best.why),
    el('div', { className: 'line', textContent: `Likely continuation: ${best.line.join(' ')}` }),
    others || null);
}

function drawWarnings() {
  const w = advice?.warnings ?? [];
  if (!w.length || pending) return card('warnings');
  card('warnings', el('h2', { textContent: 'Look before you move' }),
    el('ul', {}, ...w.map((x) => el('li', { className: x.kind, textContent: x.text }))));
}

function drawVerdict(v) {
  if (!v) return card('verdict');
  const children = [el('h2', { textContent: `${v.san}: ${HEADLINE[v.grade]}` }), bullets(v.reasons)];
  if (v.best && v.grade !== 'excellent') {
    children.push(
      el('div', {}, el('strong', { textContent: `Better was ${v.best.san}` })),
      bullets(v.best.why),
      el('div', { className: 'line', textContent: v.best.line.join(' ') }));
  }
  if (pending) {
    children.push(el('div', { className: 'actions' },
      el('button', { className: 'primary', textContent: 'Take it back and retry', onclick: retry }),
      el('button', { textContent: 'Keep my move', onclick: keep })));
  }
  card('verdict', ...children).className = `card ${v.grade}`;
}

async function drawHabits() {
  const { habits, practice } = await api('habits');
  if ($('opening').options.length === 0) fillOpenings(practice);
  if (!habits.length) return card('habits');
  card('habits', el('h2', { textContent: 'Your recurring mistakes' }),
    el('ul', {}, ...habits.slice(0, 4).map((h) => el('li', {},
      el('strong', { textContent: `${h.title} ×${h.count}. ` }), h.tip))));
}

function fillOpenings(practice) {
  const color = $('color').value === 'b' ? 'b' : 'w';
  $('opening').replaceChildren(
    el('option', { value: '', textContent: 'Any' }),
    ...practice[color].map((n) => el('option', { value: n, textContent: n })));
  $('opening').value = game.opening && practice[color].includes(game.opening) ? game.opening : '';
  $('color').onchange = () => fillOpenings(practice);
}

function status(text) {
  $('status').textContent = text;
}

function fail(err) {
  busy = false;
  status(`Something went wrong: ${err.message}. `);
  $('status').append(el('button', { textContent: 'Try again', onclick: () => next().catch(fail) }));
}

// ---- game flow ----
async function next() {
  const id = ++turnId;
  const state = await api('state', { moves: game.moves });
  if (id !== turnId) return;
  pos = state;
  advice = null;
  selected = null;
  arrows = [];
  drawBoard();
  drawMoves();
  drawHint();
  drawWarnings();
  if (pos.over) {
    busy = false;
    status(pos.winner ? `${pos.winner === game.me ? 'You win' : 'Computer wins'} by ${pos.reason}.` : `Draw: ${pos.reason}.`);
    return;
  }
  const opening = pos.opening.name ? ` · ${pos.opening.name}` : '';
  if (pos.turn !== game.me) return computerMove(id);
  busy = false;
  status(`Your move${opening}`);
  const got = await api('advise', { moves: game.moves });
  if (id !== turnId || pending || busy) return;
  advice = got;
  drawEval(got.eval);
  drawWarnings();
  drawHint();
}

async function computerMove(id) {
  busy = true;
  status('Computer is thinking…');
  const [reply] = await Promise.all([
    api('reply', { moves: game.moves, level: $('level').value }),
    new Promise((r) => setTimeout(r, 500)),
  ]);
  if (id !== turnId) return;
  card('reply', el('h2', { textContent: `Computer played ${reply.san}` }), bullets(reply.why));
  game.moves.push(reply.uci);
  save();
  await next();
}

async function play(uci) {
  const id = ++turnId;
  const before = [...game.moves];
  busy = true;
  selected = null;
  arrows = [];
  // Show the move at once, then wait for the verdict.
  drawBoard(preview(pos.fen, uci), uci);
  card('hint');
  card('warnings');
  card('reply');
  drawVerdict(null);
  status('Checking your move…');
  const v = await api('judge', { moves: before, move: uci });
  if (id !== turnId) return;
  drawEval(v.eval);
  game.moves.push(uci);
  if (v.grade === 'mistake' || v.grade === 'blunder') {
    pending = { v, uci };
    if (v.punish) arrows.push({ uci: v.punish, color: '#c9302c' });
    if (v.best) arrows.push({ uci: v.best.uci, color: '#4e9a2a' });
    drawArrows();
    drawVerdict(v);
    drawHabits().catch(console.error);
    status('Hold on. Red is their reply, green was better.');
    return;
  }
  save();
  drawVerdict(v);
  if (v.theme) drawHabits().catch(console.error);
  await next();
}

/** Board part of a FEN after a move, good enough to show while the server checks it. */
function preview(fen, uci) {
  const map = piecesFromFen(fen);
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const p = map[from];
  if (p.type === 'p' && from[0] !== to[0] && !map[to]) delete map[to[0] + from[1]];
  if (p.type === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) {
    const king = to[0] === 'g';
    map[(king ? 'f' : 'd') + from[1]] = map[(king ? 'h' : 'a') + from[1]];
    delete map[(king ? 'h' : 'a') + from[1]];
  }
  map[to] = uci[4] ? { color: p.color, type: uci[4] } : p;
  delete map[from];
  const rows = [8, 7, 6, 5, 4, 3, 2, 1].map((r) => [...'abcdefgh'].map((f) => {
    const x = map[f + r];
    return x ? (x.color === 'w' ? x.type.toUpperCase() : x.type) : '1';
  }).join(''));
  return `${rows.join('/')} ${fen.split(' ').slice(1).join(' ')}`;
}

function retry() {
  game.moves.pop();
  pending = null;
  drawVerdict(null);
  next().catch(fail);
}

function keep() {
  const { v } = pending;
  pending = null;
  save();
  drawVerdict(v);
  next().catch(fail);
}

function takeBack() {
  if (pending) return retry();
  // Back to my previous turn.
  const mine = game.me === 'w' ? 0 : 1;
  do game.moves.pop(); while (game.moves.length > mine && game.moves.length % 2 !== mine);
  save();
  drawVerdict(null);
  card('reply');
  next().catch(fail);
}

function newGame() {
  const c = $('color').value;
  Object.assign(game, {
    moves: [],
    me: c === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : c,
    level: $('level').value,
    opening: $('opening').value,
  });
  pending = null;
  save();
  drawVerdict(null);
  card('reply');
  next().catch(fail);
}

// ---- input ----
function tryMove(from, to) {
  const options = pos.legal.filter((m) => m.startsWith(from + to));
  if (!options.length) return false;
  if (options.length === 1) {
    play(options[0]).catch(fail);
    return true;
  }
  const box = $('promo');
  box.replaceChildren(...['q', 'r', 'b', 'n'].map((t) => el('button', {
    className: 'piece',
    textContent: GLYPH[t],
    ariaLabel: `promote to ${t}`,
    onclick: () => { box.hidden = true; play(from + to + t).catch(fail); },
  })));
  box.hidden = false;
  return true;
}

const canMove = () => pos && !busy && !pending && !pos.over && pos.turn === game.me;
const mine = (s) => pos.legal.some((m) => m.startsWith(s));

$('board').addEventListener('click', (e) => {
  const s = e.target.closest('.sq')?.dataset.square;
  if (!s || !canMove()) return;
  $('promo').hidden = true;
  if (selected && tryMove(selected, s)) return;
  selected = selected !== s && mine(s) ? s : null;
  drawBoard();
});
$('board').addEventListener('dragstart', (e) => {
  const s = e.target.closest('.sq')?.dataset.square;
  if (!canMove() || !mine(s)) return e.preventDefault();
  e.dataTransfer.setData('text/plain', s);
});
$('board').addEventListener('dragover', (e) => e.preventDefault());
$('board').addEventListener('drop', (e) => {
  e.preventDefault();
  const to = e.target.closest('.sq')?.dataset.square;
  const from = e.dataTransfer.getData('text/plain');
  if (to && from && canMove()) tryMove(from, to);
});

$('new').onclick = newGame;
$('undo').onclick = takeBack;
$('think').onchange = () => drawHint();

if (game.level) $('level').value = game.level;
$('color').value = game.me;
drawHabits().then(next).catch(fail);
