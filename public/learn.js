// The learning route: lessons in order, each with positions to solve.
import { $, el, keyed, bullets, card, api, status, storyView, stored, store } from './ui.js';
import { board, applyMove } from './board.js';
import { say, hush } from './voice.js';

// Which lesson treats each habit the coach records.
import { icon } from './art.js';
const LESSON_FOR = {
  'hung-piece': 'safety', 'lost-material': 'count', positional:'strategy', 'missed-win': 'free',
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
  const scroll = $('route').querySelector('ol')?.scrollTop || 0;
  const all = lessons.flatMap(l => l.exercises);
  const total = all.filter(e => solved.has(e.id)).length;
  const items = lessons.map(l => {
    const count = l.exercises.filter(e => solved.has(e.id)).length;
    const title = { mate: 'Checkmate', openings: 'Italian Game' }[l.id] || l.title;
    return el('li', { className: l === lesson ? 'current' : '' },
      el('button', { onclick: () => open(l), ariaCurrent: l === lesson ? 'step' : 'false' },
        el('span', { className: 'node ' + l.id }, icon(l.id === 'review' ? 'reset' : l.id)),
        el('span', {}, el('strong', { textContent: title }),
          el('small', { textContent: `${count}/${l.exercises.length} solved${l.id === suggested ? ' · Review' : ''}` })),
        done(l) ? icon('tick') : l === lesson && icon('next')));
  });
  $('route').replaceChildren(el('h2', {}, 'Learning path'),
    el('div', { className: 'row progress' }, `${total} of ${all.length} exercises`, el('b', {}, Math.round(100 * total / all.length) + '%')),
    el('progress', { value: total, max: all.length, ariaLabel: 'Exercises solved' }), el('ol', {}, ...items),
    keyed('q', el('button', { className:'warmup', onclick:warmup }, icon('play'), 'Mixed warm-up')));
  const list = $('route').querySelector('ol');
  list.scrollTop = scroll;
  const current = list.querySelector('.current');
  if (current) {
    const item = current.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (item.top < box.top) list.scrollTop += item.top - box.top;
    if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
  }
}

function warmup() {
  const pool = lessons.flatMap(l => l.exercises);
  const exercises = [];
  while (exercises.length < 5 && pool.length) {
    exercises.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  }
  lesson = { id:'mixed', title:'Mixed warm-up', exercises };
  index = 0;
  show();
}

function drawLesson() {
  const topic = lessons.find(l => l.exercises.includes(exercise()));
  card('lesson', el('p', {}, topic.why), el('h3', {}, 'What to do'), bullets(topic.do),
    el('h3', {}, 'What to avoid'), bullets(topic.dont),
    keyed('o', el('button', { onclick: readLesson }, icon('sound'), 'Read lesson')));
}

function readLesson() {
  hush();
  const topic = lessons.find(l => l.exercises.includes(exercise()));
  say(topic.title, topic.why, 'What to do.', ...topic.do, 'What to avoid.', ...topic.dont);
}

function drawTask(extra = {}) {
  const e = exercise();
  board.show({ context: extra.movable === false ? null : e.v ? { moves:e.moves } : { id: e.id }, fen: e.fen, legal: e.legal, flip: e.turn === 'b', check: e.check, movable: true, ...extra });
}

function show() {
  attempt++;
  const e = exercise();
  drawTask();
  drawRoute();
  drawLesson();
  card('feedback');
  const count = lesson.exercises.length;
  const at = lessons.indexOf(lesson);
  $('reset').onclick = show;
  $('pager').replaceChildren(
    keyed('[', el('button', { ariaLabel: 'Previous exercise', disabled: !index && at <= 0, onclick: () => {
      if (index) index--;
      else { lesson = lessons[at-1]; store('lesson', lesson.id); index = lesson.exercises.length - 1; }
      show();
    } }, icon('prev'))),
    el('strong', {}, `Exercise ${index+1} of ${count}`),
    ...lesson.exercises.map((item,i) => Math.abs(index-i) <= 3 && el('button', {
      className: 'dot' + (solved.has(item.id) ? ' solved' : '') + (i === index ? ' active' : ''),
      ariaLabel: 'Exercise ' + (i+1), onclick: () => { index = i; show(); },
    })),
    keyed(']', el('button', { ariaLabel: 'Next exercise', disabled: index === count-1 && (at < 0 || at === lessons.length-1), onclick: advance }, icon('next'))));
  card('task', el('h3', {}, `${at < 0 ? 'Warm-up' : 'Lesson ' + (at+1)}${solved.has(e.id) ? ' · Solved' : ''}`),
    el('h2', {}, lesson.title), el('p', {}, e.prompt),
    el('div', { className: 'actions' },
      keyed('i', el('button', { className: 'primary', onclick: () => hint().catch(fail) }, icon('hint'), 'Get a hint')),
      keyed('j', el('button', { onclick: () => reveal().catch(fail) }, 'Show answer'))));
  status(`${e.turn === 'w' ? 'White' : 'Black'} to move`);
  hush();
  say(e.prompt);
}

function open(next) {
  lesson = next;
  index = Math.max(0, lesson.exercises.findIndex((e) => !solved.has(e.id)));
  store('lesson', lesson.id);
  if (matchMedia('(max-width: 1100px)').matches) window.scrollTo(0,0);
  show();
}

function advance() {
  if (index < lesson.exercises.length - 1) {
    index++;
    return show();
  }
  if (lesson.id === 'mixed') return;
  const after = lessons[lessons.indexOf(lesson) + 1];
  if (after) open(after);
}

async function hint() {
  const id = ++attempt;
  const res = exercise().v?.best ?? await api('answer', { id: exercise().id });
  if (id !== attempt) return;
  const from = res.uci.slice(0,2);
  drawTask({ focus: from });
  const text = `Look at the piece on ${from}. ${lessons.find(l => l.exercises.includes(exercise())).do[0]}`;
  card('feedback', el('p', {}, text)).className = 'card';
  hush();
  say(text);
}

async function answer(uci) {
  const id = ++attempt;
  const e = exercise();
  const fen = applyMove(e.fen, uci);
  drawTask({ fen, last: uci, check: false, movable: false });
  hush();
  $('task').hidden = true;
  card('feedback');
  status('Looking at your move…');
  const match = e.v?.best.uci === uci;
  const res = !e.v ? await api('try', { id:e.id, move:uci }) : match
    ? { correct:true, san:e.v.best.san, title:'You found it!', reason:e.v.best.why.join(' '), story:e.v.bestStory }
    : { correct:false, san:uci, title:'Try the coach’s line', reason:e.v.reasons.join(' ') + ' Here is what happened in your game.', story:e.v.story };
  if (id !== attempt) return;
  if (res.title === 'That was a stupid move') res.title = 'This loses material or allows mate';
  if (res.correct) {
    solved.add(e.id);
    store('solved', [...solved]);
    drawRoute();
    $('pager').querySelector('.active')?.classList.add('solved');
  }
  const last = index === lesson.exercises.length - 1 && (lesson.id === 'mixed' || lessons.indexOf(lesson) === lessons.length - 1);
  card('feedback',
    el('h2', { textContent: `${res.san}: ${res.title}` }),
    res.reason && el('p', { textContent: res.reason }),
    el('h3', { textContent: 'What happens next' }),
    storyView(res.story, board),
    el('div', { className: 'actions' },
      res.correct && last && el('button', { onclick:warmup }, 'New warm-up'),
      res.correct
        ? last ? el('button', { onclick: () => $('tab-play').click() }, 'Play a game') : keyed('n', el('button', { className: 'primary', textContent: 'Next', onclick: advance }))
        : keyed('y', el('button', { className: 'primary', textContent: 'Try again', onclick: show })))).className =
    `card ${res.correct ? 'good' : 'blunder'}`;
  status(res.correct ? 'Well done.' : 'Look at what happens, then try again.');
  say(res.title, res.reason, res.story.summary);
}

async function reveal() {
  const id = ++attempt;
  const e = exercise();
  const res = e.v ? { ...e.v.best, reason:e.v.best.why.join(' ') } : await api('answer', { id: e.id });
  if (id !== attempt) return;
  drawTask({ arrows: [{ uci: res.uci, color: 'var(--good)' }] });
  card('feedback', el('h2', { textContent: `Answer: ${res.san}` }), el('p', { textContent: res.reason })).className = 'card good';
  status('Play the move yourself to lock it in.');
  hush();
  say(`The answer is ${res.san}`, res.reason);
}

function fail(err) {
  $('task').hidden = false;
  status(`Something went wrong: ${err.message}.`);
}

async function load() {
  ({ lessons } = await api('lessons'));
  const reviews = stored('reviews', []);
  if (reviews.length) lessons.push({
    id:'review', title:'Retry mistakes', exercises:reviews,
    why:'These positions come from your last 30 distinct mistakes. Find the move the engine preferred at the time.',
    do:['Check the strongest reply to your original move.', 'Compare what you win with what you give up.'],
    dont:['Other good moves can exist. This drill asks for one specific move.'],
  });
  const { habits } = await api('habits');
  suggested = habits.map((h) => LESSON_FOR[h.theme]).find(Boolean) ?? null;
}

export function activate() {
  board.onMove = (uci) => answer(uci).catch(fail);
  load().then(() => {
    if (document.body.dataset.screen !== 'learn') return;
    lesson = lessons.find((l) => l.id === stored('lesson', null)) ?? lessons[0];
    open(lesson);
  }).catch(fail);
}

export function deactivate() {
  attempt++;
  hush();
}
