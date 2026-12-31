// The game screen: play the computer with the coach beside the board.
import { $, el, bullets, card, api, status, storyView, stored, store } from './ui.js';
import { board, applyMove } from './board.js';
import { say, hush } from './voice.js';

const HEADLINE = {
  best: 'Best move!', excellent: 'Excellent', good: 'Good move',
  inaccuracy: 'Not your best', mistake: 'That was a stupid move', blunder: 'Very stupid move!',
};

const saved = stored('game', null);
const game = Array.isArray(saved?.moves) ? saved : { moves: [], me: 'w' };
let pos = null;        // position from the server
let pending = null;    // a bad move waiting for "take back" or "keep"
let busy = false;
let active = false;
let turnId = 0;        // bumped whenever late answers must be dropped
let hintId = 0;

const save = () => store('game', game);
const opening = () => $('opening').value || undefined;
const myTurn = () => pos && !pos.over && pos.turn === game.me;

function drawPosition(extra = {}) {
  board.show({
    fen: pos.fen,
    legal: pos.legal,
    flip: game.me === 'b',
    last: game.moves.at(-1),
    check: pos.check,
    movable: myTurn() && !busy && !pending,
    ...extra,
  });
}

function drawMoves() {
  const h = pos.history;
  let text = '';
  for (let i = 0; i < h.length; i += 2) text += `${i / 2 + 1}. ${h[i]} ${h[i + 1] ?? ''}  `;
  $('moves').textContent = text;
  $('undo').disabled = !game.moves.length || (game.me === 'b' && game.moves.length < 2);
}

function resetEval() {
  $('evalfill').style.height = '50%';
  $('evaltext').textContent = '';
}

function drawEval(e) {
  if (!e) return;
  $('evalfill').style.height = `${e.white}%`;
  $('evalbar').classList.toggle('flipped', game.me === 'b');
  $('evaltext').textContent = `Score ${e.text} (+ favours White)`;
}

// ---- before a move ----
function offerHint() {
  card('hint', el('button', { textContent: 'I\'m stuck: show me', onclick: () => showHint().catch(fail) }));
}

async function showHint() {
  const id = turnId;
  const mine = ++hintId;
  card('hint', el('div', { textContent: 'Looking ahead…' }));
  const got = await api('advise', { moves: game.moves, opening: opening() });
  if (id !== turnId || mine !== hintId || pending || busy) return;
  const [best, ...rest] = got.suggestions;
  board.update({ arrows: [{ uci: best.uci, color: '#4e9a2a' }] });
  drawEval(got.eval);
  say(`Best move: ${best.san}`, ...best.why,
    got.avoid[0] && `Do not play ${got.avoid[0].san}. ${got.avoid[0].story.summary}`);
  card('hint',
    el('p', { className: 'plan', textContent: got.plan }),
    el('h2', { textContent: `Best move: ${best.san}` }),
    el('h3', { textContent: 'Why' }),
    bullets(best.why),
    el('h3', { textContent: 'What happens if you play it' }),
    storyView(got.story, board),
    got.avoid.length > 0 && el('div', {},
      el('h3', { textContent: 'Do not play' }),
      ...got.avoid.map((a) => el('details', { className: 'avoid' },
        el('summary', { textContent: `${a.san}: ${a.story.summary}` }),
        storyView(a.story, board)))),
    got.warnings.length > 0 && el('div', {},
      el('h3', { textContent: 'Watch' }),
      el('ul', {}, ...got.warnings.map((w) => el('li', { className: w.kind, textContent: w.text })))),
    rest.length > 0 && el('details', {}, el('summary', { textContent: 'Other good moves' }),
      ...rest.map((s) => el('div', {}, el('strong', { textContent: `${s.san} (${s.score})` }), bullets(s.why)))));
}

// ---- after a move ----
function drawVerdict(v) {
  if (!v) return card('verdict');
  const bad = Boolean(v.story);
  card('verdict',
    el('h2', { textContent: `${v.san}: ${HEADLINE[v.grade]}` }),
    bad && el('h3', { textContent: 'Why' }),
    bullets(v.reasons),
    bad && el('h3', { textContent: 'If you play it' }),
    storyView(v.story, board),
    bad && v.best && el('div', {},
      el('h3', { textContent: `You should have played ${v.best.san}` }),
      bullets(v.best.why),
      el('details', {}, el('summary', { textContent: `See where ${v.best.san} leads` }), storyView(v.bestStory, board))),
    pending && el('div', { className: 'actions sticky' },
      el('button', { className: 'primary', textContent: 'Take it back and retry', onclick: retry }),
      el('button', { textContent: 'Keep my move', onclick: keep }))).className = `card ${v.grade}`;
}

function narrateVerdict(v) {
  const bad = Boolean(v.story);
  say(`${HEADLINE[v.grade]}`,
    ...(bad ? v.reasons : []),
    bad && v.best ? `You should have played ${v.best.san}` : null,
    bad && v.best ? v.best.why[0] : null);
}

function showPending() {
  const { v, uci } = pending;
  const arrows = [];
  if (v.punish) arrows.push({ uci: v.punish, color: '#c9302c' });
  if (v.best) arrows.push({ uci: v.best.uci, color: '#4e9a2a' });
  drawPosition({ fen: applyMove(pos.fen, uci), last: uci, check: false, arrows, movable: false });
  drawVerdict(v);
  status('Hold on. Red is their reply, green was better.');
}

export async function drawHabits() {
  const { habits } = await api('habits');
  if (!habits.length) return card('habits');
  card('habits', el('h2', { textContent: 'Your recurring mistakes' }),
    el('ul', {}, ...habits.slice(0, 4).map((h) => el('li', {},
      el('strong', { textContent: `${h.title} ×${h.count}. ` }), h.tip))));
}

function fail(err) {
  busy = false;
  status(`Something went wrong: ${err.message}. `);
  $('status').append(el('button', { textContent: 'Try again', onclick: () => next().catch(fail) }));
}

// ---- game flow ----
async function next() {
  if (!active) return;
  const id = ++turnId;
  // A move still waiting for a decision is shown on top of the position before it.
  const moves = pending ? game.moves.slice(0, -1) : game.moves;
  const state = await api('state', { moves, opening: opening() });
  if (id !== turnId) return;
  pos = state;
  busy = false;
  if (pending) return showPending();
  drawPosition();
  drawMoves();
  card('hint');
  if (pos.over) {
    status(pos.winner ? `${pos.winner === game.me ? 'You win' : 'Computer wins'} by ${pos.reason}.` : `Draw: ${pos.reason}.`);
    return;
  }
  if (!myTurn()) return computerMove(id);
  status(`Your move${pos.opening.name ? ` · ${pos.opening.name}` : ''}`);
  if ($('coach').checked) await showHint();
  else offerHint();
}

async function computerMove(id) {
  busy = true;
  status('Computer is thinking…');
  const [reply] = await Promise.all([
    api('reply', { moves: game.moves, level: $('level').value, opening: opening() }),
    new Promise((r) => setTimeout(r, 500)),
  ]);
  if (id !== turnId) return;
  say(`Computer played ${reply.san}`);
  card('reply', el('h2', { textContent: `Computer played ${reply.san}` }),
    el('details', { open: $('coach').checked }, el('summary', { textContent: 'Why did it do that?' }), bullets(reply.why)));
  game.moves.push(reply.uci);
  save();
  await next();
}

async function play(uci) {
  const id = ++turnId;
  const before = [...game.moves];
  busy = true;
  hush();
  // Show the move at once, then wait for the verdict.
  drawPosition({ fen: applyMove(pos.fen, uci), last: uci, check: false, movable: false });
  card('hint');
  card('reply');
  drawVerdict(null);
  status('Checking your move…');
  const v = await api('judge', { moves: before, move: uci, opening: opening() });
  if (id !== turnId) return;
  drawEval(v.eval);
  game.moves.push(uci);
  if (v.theme) drawHabits().catch(console.error);
  narrateVerdict(v);
  if (v.grade === 'mistake' || v.grade === 'blunder') {
    pending = { v, uci };
    return showPending();
  }
  save();
  drawVerdict(v);
  await next();
}

function retry() {
  hush();
  game.moves.pop();
  pending = null;
  drawVerdict(null);
  next().catch(fail);
}

function keep() {
  const { v } = pending;
  hush();
  pending = null;
  save();
  drawVerdict(v);
  next().catch(fail);
}

function takeBack() {
  if (pending) return retry();
  hush();
  // Back to my previous turn.
  const parity = game.me === 'w' ? 0 : 1;
  do game.moves.pop(); while (game.moves.length > parity && game.moves.length % 2 !== parity);
  save();
  drawVerdict(null);
  card('reply');
  resetEval();
  next().catch(fail);
}

function newGame() {
  hush();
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
  resetEval();
  next().catch(fail);
}

function fillOpenings(practice) {
  const names = practice[$('color').value === 'b' ? 'b' : 'w'];
  $('opening').replaceChildren(
    el('option', { value: '', textContent: 'Any' }),
    ...names.map((n) => el('option', { value: n, textContent: n })));
  $('opening').value = names.includes(game.opening) ? game.opening : '';
}

export async function init() {
  if (game.level) $('level').value = game.level;
  $('color').value = game.me;
  const { practice } = await api('habits');
  fillOpenings(practice);
  $('color').onchange = () => fillOpenings(practice);
  $('new').onclick = newGame;
  $('undo').onclick = takeBack;
  $('coach').checked = stored('coachMode', false);
  $('coach').onchange = () => {
    store('coachMode', $('coach').checked);
    if (!active || !myTurn() || busy || pending) return;
    hintId++;
    drawPosition();
    if ($('coach').checked) showHint().catch(fail);
    else offerHint();
  };
}

export function activate() {
  active = true;
  board.onMove = (uci) => play(uci).catch(fail);
  drawHabits().then(next).catch(fail);
}

export function deactivate() {
  active = false;
  turnId++;
  hush();
}
