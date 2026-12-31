// The learning route: lessons in order, each with positions to solve.
import { $, el, bullets, card, api, status, storyView, stored, store } from './ui.js';
import { board, applyMove } from './board.js';
import { say, hush } from './voice.js';

// Which lesson treats each habit the coach records.
const LESSON_FOR = {
  'hung-piece': 'safety', 'lost-material': 'safety', 'missed-win': 'free',
  'allowed-mate': 'mate', 'missed-mate': 'mate', 'walked-into-tactic': 'forks', opening: 'openings',
};

let lessons = [];
let lesson = null;
let index = 0;
let suggested = null;
let attempt = 0;       // bumped whenever a late answer must be dropped
const solved = new Set(stored('solved', []));

const exercise = () => lesson.exercises[index];
const done = (l) => l.exercises.every((e) => solved.has(e.id));

function drawRoute() {
  const items = lessons.map((l, i) => {
    const count = l.exercises.filter((e) => solved.has(e.id)).length;
    return el('li', { className: `${l === lesson ? 'current' : ''} ${done(l) ? 'done' : ''}` },
      el('button', { onclick: () => open(l) },
        el('span', { className: 'node', textContent: done(l) ? '✓' : i + 1 }),
        el('span', {}, el('strong', { textContent: l.title }),
          el('small', { textContent: `${count} of ${l.exercises.length} solved${l.id === suggested ? ' · work on this' : ''}` }))));
  });
  $('route').replaceChildren(el('h2', { textContent: 'Your route' }), el('ol', {}, ...items));
}

function drawLesson() {
  card('lesson',
    el('h2', { textContent: lesson.title }),
    el('p', { textContent: lesson.why }),
    el('h3', { textContent: 'What to do' }),
    bullets(lesson.do),
    el('h3', { textContent: 'What not to do' }),
    bullets(lesson.dont),
    el('div', { className: 'actions' },
      el('button', { textContent: '🔊 Read this lesson to me', onclick: readLesson })));
}

function readLesson() {
  hush();
  say(lesson.title, lesson.why, 'What to do.', ...lesson.do, 'What not to do.', ...lesson.dont);
}

function drawTask(extra = {}) {
  const e = exercise();
  board.show({ fen: e.fen, legal: e.legal, flip: e.turn === 'b', check: e.check, movable: true, ...extra });
}

function show() {
  attempt++;
  const e = exercise();
  drawTask();
  drawRoute();
  drawLesson();
  card('feedback');
  card('task',
    el('h2', { textContent: `Exercise ${index + 1} of ${lesson.exercises.length}${solved.has(e.id) ? ' ✓' : ''}` }),
    el('p', { textContent: e.prompt }),
    el('div', { className: 'actions' },
      el('button', { textContent: 'Show answer', onclick: () => reveal().catch(fail) }),
      el('button', { textContent: 'Reset', onclick: show }),
      index > 0 && el('button', { textContent: 'Previous', onclick: () => { index--; show(); } }),
      index < lesson.exercises.length - 1 && el('button', { textContent: 'Skip', onclick: () => { index++; show(); } })));
  status(`${e.turn === 'w' ? 'White' : 'Black'} to move. Play your answer on the board.`);
  hush();
  say(e.prompt);
}

function open(next) {
  lesson = next;
  index = Math.max(0, lesson.exercises.findIndex((e) => !solved.has(e.id)));
  store('lesson', lesson.id);
  show();
}

function advance() {
  if (index < lesson.exercises.length - 1) {
    index++;
    return show();
  }
  const after = lessons[lessons.indexOf(lesson) + 1];
  if (after) open(after);
}

async function answer(uci) {
  const id = ++attempt;
  const e = exercise();
  const fen = applyMove(e.fen, uci);
  drawTask({ fen, last: uci, check: false, movable: false });
  hush();
  status('Looking at your move…');
  const res = await api('try', { id: e.id, move: uci });
  if (id !== attempt) return;
  if (res.correct) {
    solved.add(e.id);
    store('solved', [...solved]);
    drawRoute();
  }
  const last = index === lesson.exercises.length - 1 && lessons.indexOf(lesson) === lessons.length - 1;
  card('feedback',
    el('h2', { textContent: `${res.san}: ${res.title}` }),
    res.reason && el('p', { textContent: res.reason }),
    el('h3', { textContent: 'What happens next' }),
    storyView(res.story, board),
    el('div', { className: 'actions' },
      res.correct
        ? !last && el('button', { className: 'primary', textContent: 'Next', onclick: advance })
        : el('button', { className: 'primary', textContent: 'Try again', onclick: show }))).className =
    `card ${res.correct ? 'good' : 'blunder'}`;
  status(res.correct ? 'Well done.' : 'Look at what happens, then try again.');
  say(res.title, res.reason, res.story.summary);
}

async function reveal() {
  const id = ++attempt;
  const e = exercise();
  const res = await api('answer', { id: e.id });
  if (id !== attempt) return;
  drawTask({ arrows: [{ uci: res.uci, color: '#4e9a2a' }] });
  card('feedback', el('h2', { textContent: `Answer: ${res.san}` }), el('p', { textContent: res.reason })).className = 'card good';
  status('Play the move yourself to lock it in.');
  hush();
  say(`The answer is ${res.san}`, res.reason);
}

function fail(err) {
  status(`Something went wrong: ${err.message}.`);
}

async function load() {
  if (!lessons.length) ({ lessons } = await api('lessons'));
  const { habits } = await api('habits');
  suggested = habits.map((h) => LESSON_FOR[h.theme]).find(Boolean) ?? null;
}

export function activate() {
  board.onMove = (uci) => answer(uci).catch(fail);
  load().then(() => {
    if (document.body.dataset.mode !== 'learn') return;
    lesson ??= lessons.find((l) => l.id === stored('lesson', null)) ?? lessons[0];
    open(lesson);
  }).catch(fail);
}

export function deactivate() {
  attempt++;
  hush();
}
