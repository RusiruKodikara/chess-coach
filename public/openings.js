import { $, api, card, el, keyed, bullets, status, stored, store } from './ui.js';
import { board } from './board.js';
import { hush, say } from './voice.js';
import { icon } from './art.js';

let book, entry, steps, index, request = 0;
const counts = stored('repetitions', {});
const side = () => $('side').value;
const key = line => side() + line.name;
const first = () => side() === 'w' ? 0 : 1;
const fail = error => status(error.message);

function list() {
  const query = $('filter').value.toLowerCase();
  const matches = book.filter(line => line.name.toLowerCase().includes(query));
  $('book').replaceChildren(...matches.map(line => el('button', {
    ariaPressed: String(line === entry), onclick: () => load(line).catch(fail)
  }, line.name, el('small', {}, `${counts[key(line)] || 0}×`))));
  if (!matches.length) $('book').append('No matching openings.');
}

async function load(line) {
  const id = ++request;
  hush();
  entry = line;
  if (matchMedia('(max-width: 1100px)').matches) window.scrollTo(0,0);
  store('line', line.name);
  list();
  status('Preparing line…');
  board.show({ fen:'8/8/8/8/8/8/8/8 w' });
  card('feedback');
  card('task');
  $('pager').replaceChildren();
  $('reset').disabled = true;
  const response = await api('book', { name: line.name });
  if (id !== request) return;
  steps = response.steps;
  $('reset').disabled = false;
  $('reset').onclick = () => show(first());
  card('lesson', el('p', {}, entry.idea), el('p', {}, entry.moves.map((m,i) => i%2 ? m : `${i/2+1}. ${m}`).join(' ')),
    el('p', {}, 'This drill follows one example line. Other moves may also be good.'));
  show(first());
}

function show(i) {
  hush();
  index = i;
  const step = steps[i];
  const last = steps[i-1];
  board.show({ fen:step.fen, legal:step.legal, last:last?.uci, movable:true, flip:side()==='b',
    context:{ moves:steps.slice(0,i).map(s => s.uci) } });
  const prompt = last ? `They played ${last.san}. What comes next?` : 'Play the first move of this line.';
  status(side()==='w' ? 'White to move' : 'Black to move');
  card('feedback');
  card('task', el('h3', {}, 'Opening practice'), el('h2', {}, entry.name), el('p', {}, prompt),
    el('div', { className:'actions' },
      keyed('i', el('button', { className:'primary', onclick: () => {
        board.update({ overlay:null, arrows:[{ uci:step.uci, color:'var(--good)' }] });
        card('feedback', el('h2', {}, step.san), bullets(step.why)).className = 'card';
        hush(); say(step.san, ...step.why);
      } }, icon('hint'), 'Show move')),
      keyed('0', el('button', { onclick: () => show(first()) }, 'Restart line'))));
  $('pager').replaceChildren(el('strong', {}, `Move ${1+Math.floor(i/2)} of ${Math.ceil((steps.length-first())/2)}`));
  say(prompt);
}

function answer(uci) {
  hush();
  const step = steps[index];
  if (uci !== step.uci) {
    const text = 'That move is outside this line. Try again or reveal the book move.';
    card('feedback', el('p', {}, text)).className = 'card';
    say(text);
    return;
  }
  board.show({ fen:step.after, last:uci });
  const finished = index + 2 >= steps.length;
  if (finished) {
    counts[key(entry)] = (counts[key(entry)] || 0) + 1;
    store('repetitions', counts);
    list();
  }
  $('task').hidden = true;
  status(finished ? 'Line complete' : 'Correct move');
  card('feedback', el('h2', {}, step.san), bullets(step.why), el('p', {}, entry.idea),
    keyed('n', el('button', { className:'primary', onclick: () => show(finished ? first() : index+2) },
      finished ? 'Repeat line' : 'Next move'))).className = 'card good';
  say(step.san, ...step.why, finished && entry.idea);
}

export async function activate() {
  const id = ++request;
  board.onMove = answer;
  $('side').value = stored('practiceSide', 'w');
  $('side').onchange = () => { store('practiceSide',side()); load(entry).catch(fail); };
  try {
    book ??= (await api('book')).book;
    if (id !== request) return;
    $('filter').oninput = list;
    await load(book.find(line => line.name === stored('line', '')) || book[0]);
  } catch (error) { fail(error); }
}

export function deactivate() { request++; hush(); $('reset').disabled = false; }
