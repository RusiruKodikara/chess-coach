// The game screen: play the computer with the coach beside the board.
import { $, el, keyed, bullets, card, api, status, storyView, stored, store } from './ui.js';
import { board, applyMove, piecesFromFen } from './board.js';
import { icon } from './art.js';
import { say, hush, inspectCue } from './voice.js';

const HEADLINE = {
  best: 'Best move!', excellent: 'Excellent', good: 'Good move',
  inaccuracy: 'Not your best', mistake: 'Mistake', blunder: 'Blunder',
};

const saved = stored('game', null);
const game = Array.isArray(saved?.moves) ? saved : { moves: [], me: 'w' };
let pos = null;        // position from the server
let pending = null;    // a bad move waiting for "take back" or "keep"
let busy = false;
let active = false;
let turnId = 0;        // bumped whenever late answers must be dropped
let hintId = 0;

game.grades ??= {};
game.notes ??= {};
const save = () => store('game', game);
const opening = () => game.opening || undefined;
const after = () => $('support').value === 'after';
const live = () => $('support').value === 'live';
const guided = () => $('support').value === 'guided';
const solo = () => $('support').value === 'solo';
let ticking = null;
let start = 0;
let reviewing = false;
const remaining = side => game.clock[side] - (ticking === side ? performance.now() - start : 0);
function renderClock() {
  $('clocks').hidden = !game.clock;
  if (!game.clock) return;
  for (const side of ['mine','them']) {
    const seconds = Math.max(0, Math.ceil(remaining(side)/1000));
    $(side).textContent = (side === 'mine' ? 'You ' : 'CPU ') + Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0');
    $(side).classList.toggle('running', ticking === side);
  }
}
function stopClock() {
  if (ticking) {
    game.clock[ticking] = Math.max(0, remaining(ticking));
    ticking = null;
    save();
  }
  renderClock();
}
function flag() {
  if (!ticking || remaining(ticking) > 0) return false;
  const lost = ticking === 'mine';
  hush();
  stopClock();
  turnId++;
  busy = false;
  $('undo').disabled = true;
  game.timeout = lost ? 'Out of time' : 'Computer out of time';
  save();
  drawPosition({ movable:false, context:null });
  $('coaching').classList.remove('reviewing');
  status(game.timeout);
  report();
  return true;
}
function runClock(side) {
  if (!game.clock || game.timeout || !active) return;
  ticking = side;
  start = performance.now();
  renderClock();
}
function increment(side) {
  if (game.clock) game.clock[side] += game.clock.increment;
}
setInterval(() => { if (ticking && !flag()) renderClock(); }, 250);
window.addEventListener('pagehide', stopClock);
const myTurn = () => pos && !game.timeout && !pos.over && pos.turn === game.me;

function drawPosition(extra = {}) {
  board.show({
    fen: pos.fen,
    legal: pos.legal,
    flip: game.me === 'b',
    last: game.moves.at(-1),
    check: pos.check,
    context: myTurn() && !busy && !pending && !solo() && !after() ? { moves:game.moves } : null,
    movable: myTurn() && !busy && !pending,
    ...extra,
  });
}

function drawMoves() {
  const h = pos.history;
  $('coaching').classList.remove('reviewing');
  reviewing = false;
  $('live').hidden = true;
  $('moves').replaceChildren();
  if (!h.length) $('moves').append(el('small', {}, 'No moves yet'));
  let fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w';
  h.forEach((san,i) => {
    if (!(i%2)) $('moves').append(el('span', {}, (i/2+1)+'.'));
    const uci = game.moves[i];
    fen = applyMove(fen, uci);
    const snapshot = fen;
    $('moves').append(el('button', { onclick: () => {
      if (busy || pending) return;
      if (matchMedia('(max-width: 1100px)').matches) window.scrollTo(0,0);
      reviewing = true;
      $('askHelp').hidden = true;
      hush();
      $('coaching').classList.add('reviewing');
      const hide = !pos.over && !game.timeout && (solo() || (after() && i === h.length-1 && myTurn()));
      const note = !hide && game.notes[i+1];
      const grade = !hide && game.grades[i+1];
      card('historyNote', el('h2', {}, `${Math.floor(i/2)+1}${i%2 ? '…' : '.'} ${san}`),
        grade && el('h3', {}, HEADLINE[grade]),
        note && bullets(note),
        el('button', { onclick: () => $('live').click() }, 'Return to game'));
      say(cue([san,...(note || [])].join('. '), 'Review', grade ? 'good' : 'opponent', uci,snapshot));
      $('live').hidden = false;

      status('Review · ' + san);
    } }, san));
  });
  $('moves').scrollTop = $('moves').scrollHeight;
  $('undo').disabled = !!game.timeout || !game.moves.length || (game.me === 'b' && game.moves.length < 2);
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
const cue = (text,label,kind,uci,fen=pos?.fen) => ({text,label,kind,uci,fen});
const lineCue = (step,label,text,kind) => cue(text || step.text,label,kind || (step.you?'good':'opponent'),step.uci,step.fen);

// Use a legal move's actual destination position, except for attack arrows
// (a checking piece pointing at the king does not capture the king).
function threatPosition(arrow) {
  const map=piecesFromFen(pos.fen);
  return arrow && map[arrow.slice(0,2)] && map[arrow.slice(2,4)]?.type !== 'k'
    ? applyMove(pos.fen,arrow) : pos.fen;
}

function explainOpponent() {
  const info = pos.opponent;
  if (!info || solo()) return card('reply');
  const { san, move, why, priority, decision, text, arrow } = info;
  // Retain the played move and its explanation for backwards navigation.
  const kind = { stop:'danger', compare:'opponent', counter:'good', continue:'opponent' }[priority];
  const parts = [
    cue(`They played ${san}. ${why}`, 'Their move', 'opponent', move),
    cue(`${decision}. ${text}`, decision, kind, arrow,threatPosition(arrow || null)),
  ];
  const buttons = parts.map((part,i) => el('button', { onclick: () => {
    inspectCue(part);
  } }, el('strong', {}, i ? decision : `They played ${san}`), i ? text : why));
  card('reply', ...buttons).dataset.priority = priority;
  if (live() || guided()) say(...parts);
  else say(parts[0]);
}

document.addEventListener('coach-cue', ({detail}) => {
  for (const button of $('reply').querySelectorAll('button')) {
    const label = button.firstElementChild.textContent;
    const current = detail && (detail.label === label || (detail.label === 'Their move' && button === $('reply').firstElementChild));
    button.setAttribute('aria-current', String(!!current));
  }
});

function drawPlan(plan) {
  const line = el('div', { className:'planLine' });
  const reset = el('button', { ariaLabel:'Return to current position', title:'Return to current position',
    onclick: () => inspectCue(null) }, icon('reset'));
  for (const step of plan.steps) {
    const label = step.you ? 'You' : 'They';
    line.append(el('button', {
      onclick: () => {
        inspectCue(lineCue(step, label+' · '+step.san, step.text || `${label} could play ${step.san}.`));
      },
    }, el('small', {}, label), step.san));
  }
  line.append(reset);
  card('focus', el('h3', {}, 'Your plan'), el('h2', {}, plan.title), el('p', {}, plan.text),
    el('h3', {}, 'One possible line'), line,
    plan.follow && el('p', { className:'follow' }, plan.follow),
    plan.goal && el('p', { className:'longGoal' }, plan.goal));
  const frames=plan.steps.map((step,i)=>{
    const label = i===0 ? 'Your plan' : step.you ? 'Follow-up' : 'Possible reply';
    const words = i===0 ? plan.title+'. '+plan.text
      : (step.you ? 'Consider ' : 'They might play ')+step.san+'. '+(step.text || '');
    return lineCue(step,label,words);
  });
  if (plan.goal) {
    const last=plan.steps.at(-1);
    // Draw the complete route on the copy, including any intermediate stop.
    const route=plan.steps.filter(s=>s.you && s.uci!==last.uci && s.uci.slice(2,4)===last.uci.slice(0,2));
    frames.push({...lineCue(last,'Longer plan',plan.goal),
      arrows:[...route.map(s=>s.uci),last.uci],squares:plan.goal.match(/[a-h][1-8]/g)});
  }
  say(...frames);
}

async function loadPlan(focus) {
  const id = turnId;
  const mine = ++hintId;
  let plan;
  try {
    ({ plan } = await api('plan', { moves:game.moves, opening:opening() }));
  } catch {
    // Retain the board-based prompt if the optional search fails.
  }
  if (id !== turnId || mine !== hintId || busy || pending || reviewing || !live()) return;
  if (plan) {
    drawPlan(plan);
    const hint = $('hint').querySelector('button');
    if (hint) hint.replaceChildren(icon('hint'), 'Analyze this position');
  }
  else say(focus.title, focus.text);
}

function clueForTurn() {
  const focus = pos.focus;
  if (!focus?.quiet) return focus?.text || 'What changed on their last move? Check for undefended pieces on both sides.';
  if (!game.moves.length) return focus.text;
  const prior = pos.opponent;
  if (prior && prior.priority !== 'continue') return prior.why + ' What could happen if you ignore that move?';
  // A rook trapped on its home square often has the fewest moves in the
  // opening. Prompt development before asking about that rook's activity.
  if (game.moves.length < 16) {
    const home = game.me === 'w' ? '1' : '8';
    const pieces = piecesFromFen(pos.fen);
    const ready = [...'bcfg'].map(f => f+home).filter(square => {
      const piece = pieces[square];
      return piece?.color === game.me && ['n','b'].includes(piece.type) &&
        pos.legal.some(move => move.startsWith(square));
    });
    if (ready.length) {
      const piece = pieces[ready[0]].type === 'n' ? 'knight' : 'bishop';
      return `Look at your ${piece} on ${ready[0]}. Where could it help control the centre without being taken for free?`;
    }
  }
  // A book description can reveal the actual continuation.
  return pos.opening.idea ? 'Which piece could you improve without leaving another piece unprotected?' : focus.text;
}

function askCoach() {
  if (!after() || !myTurn() || busy || pending || reviewing) return;
  hush();
  const clue = clueForTurn();
  $('askCoach').hidden = true;
  $('revealMove').hidden = false;
  say(cue(clue, 'Clue', 'neutral'));
}
function offerHint() {
  $('askHelp').hidden = !after();
  $('askCoach').hidden = false;
  $('revealMove').hidden = true;
  if (after()) {
    card('reply');
    return card('hint');
  }
  if (solo()) return card('hint', el('p', {}, 'Play independently. Review missed tactics in Learn after the game.'));
  explainOpponent();
  const focus = pos.focus;
  // The decision already covers immediate danger.
  const urgent = pos.opponent && pos.opponent.priority !== 'continue';
  if ((live() || guided()) && focus && !urgent) {
    card('focus', el('h3', {}, 'Your move'), el('h2', {}, focus.title), el('p', {}, focus.text));
    if (focus.quiet && live()) loadPlan(focus);
    else if (!focus.quiet) say(cue(focus.title+'. '+focus.text,'Look here','neutral'));
  }
  if (guided()) return showHint();
  card('hint',
    !live() && el('p', {}, pos.opening.idea || 'What can they take? Look for checks, captures and threats before you move.'),
    keyed('i', el('button', { className:'primary', onclick: () => { hush(); showHint().catch(fail); } }, icon('hint'), 'Show best move')));
}

async function showHint() {
  const id = turnId;
  const mine = ++hintId;
  card('hint', el('div', { textContent: 'Looking ahead…' }));
  const got = await api('advise', { moves: game.moves, opening: opening() });
  if (id !== turnId || mine !== hintId || pending || busy || reviewing) return;
  const [best, ...rest] = got.suggestions;
  if (got.strategy && (!pos.opponent || pos.opponent.priority === 'continue')) drawPlan(got.strategy);
  else got.strategy = null;

  drawEval(got.eval);
  const trap = got.avoid[0];
  const punishment = trap?.story.steps[1];
  say(!got.strategy && lineCue(got.story.steps[0],'Suggestion',`Try ${best.san}. ${best.why.join(' ')}`),
    trap && lineCue(trap.story.steps[0],'Avoid',`Avoid ${trap.san}.`,'danger'),
    ...((punishment && trap.story.steps.slice(1)) || []).map((step,i,rest) =>
      lineCue(step,step.you?'Your reply':'Their reply',step.text+(i===rest.length-1?' '+trap.story.summary:''),step.you?'neutral':'danger')));
  card('hint',
    !pos.focus && el('p', { className: 'plan', textContent: got.plan }),
    !got.strategy && el('h2', { textContent: `Best move: ${best.san}` }),
    !got.strategy && el('h3', { textContent: 'Why' }),
    !got.strategy && bullets(best.why),
    el('details', {}, el('summary', {}, 'Calculate the next moves'), storyView(got.story, board)),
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
  const compare = (line, label) => el('button', { onclick: () => {
    inspectCue(lineCue(line.steps[0],label,line.steps[0].text+' '+line.summary,line===v.story?'danger':'good'));
  } }, label);
  card('verdict',
    el('h2', {}, `${v.san} · ${HEADLINE[v.grade]}`),
    bullets(v.reasons),
    bad && v.best && el('div', {},
      el('h3', {}, `Try ${v.best.san} instead`),
      bullets(v.best.why),
      el('div', { className:'actions' },
        compare(v.story, 'Your ' + v.san), compare(v.bestStory, 'Better ' + v.best.san)),
      el('details', {}, el('summary', {}, 'How they can punish it'), storyView(v.story, board)),
      el('details', {}, el('summary', {}, 'How the alternative works'), storyView(v.bestStory, board))),
    pending && el('div', { className: 'actions sticky' },
      keyed('y', el('button', { className: 'primary', textContent: 'Try again', onclick: retry })),
      keyed('k', el('button', { textContent: 'Keep move', onclick: keep })))).className = `card ${v.grade}`;
}

function narrateVerdict(v, uci) {
  const bad = Boolean(v.story);
  const reasons = bad || after() ? v.reasons : live() && v.reasons.length
    ? [v.reasons[0].split(/(?<=[.!?])\s+/)[0]] : [];
  const played=applyMove(pos.fen,uci);
  // Review the threat from the position the player actually faced. The
  // computer's next reply belongs to the next turn, never to this review.
  const prior = after() && pos.opponent;
  const context = prior ? [
    cue(`Before your move, they played ${prior.san}. ${prior.why}`, 'Before your move', 'opponent', prior.move),
    cue(prior.text, 'Plan before your move', prior.priority === 'stop' ? 'danger' : 'opponent',
      prior.arrow, threatPosition(prior.arrow)),
  ] : [];
  say(cue(HEADLINE[v.grade], 'Your move', bad ? 'danger' : 'good', uci,played),
    ...context,
    ...reasons.map(text => cue(text, bad ? 'Why it hurts' : 'Why it works',
      bad ? 'danger' : 'good', bad && v.punish || uci,v.story?.steps[1]?.fen || played)),
    bad && v.best && cue(`Instead, try ${v.best.san}. ${v.best.why[0]}`, 'Alternative','good',v.best.uci,v.bestStory.steps[0].fen));
}

function showPending() {
  const { v, uci } = pending;
  drawPosition({ fen:applyMove(pos.fen, uci), last:uci, check:false, movable:false });
  $('undo').disabled = false;
  drawVerdict(v);
  status('Compare your options');
}

export async function drawHabits() {
  const { habits } = await api('habits');
  if (!habits.length || solo()) return card('habits');
  card('habits', el('h2', { textContent: 'Your recurring mistakes' }),
    el('ul', {}, ...habits.slice(0, 4).map((h) => el('li', {},
      el('strong', { textContent: `${h.title} ×${h.count}. ` }), h.tip))));
}

function fail(err) {
  stopClock();
  busy = false;
  status(`Something went wrong: ${err.message}. `);
  $('status').append(el('button', { textContent: 'Try again', onclick: () => next().catch(fail) }));
}

function report() {
  $('askHelp').hidden = true;
  card('focus');
  const grades = Object.values(game.grades);
  const missed = grades.filter(g => g === 'mistake' || g === 'blunder').length;
  const strong = grades.filter(g => ['best','excellent','good'].includes(g)).length;
  const reviews = stored('reviews', []);
  card('hint', el('h2', {}, 'Game review'),
    el('p', {}, `${grades.length} graded moves · ${strong} good or better · ${missed} mistakes or blunders`),
    el('p', {}, 'Select a move in the history to revisit the position.'),
    reviews.length && el('button', { className:'primary', onclick: () => {
      store('lesson','review');
      $('tab-learn').click();
    } }, 'Retry saved mistakes'));
}

// ---- game flow ----
async function next() {
  $('askHelp').hidden = true;
  if (!active) return;
  stopClock();
  busy = true;
  reviewing = false;
  $('live').hidden = true;
  $('coaching').classList.remove('reviewing');
  $('undo').disabled = true;
  const id = ++turnId;
  // A move still waiting for a decision is shown on top of the position before it.
  const moves = pending ? game.moves.slice(0, -1) : game.moves;
  const state = await api('state', { moves, opening: opening(), player:game.me });
  if (id !== turnId) return;
  pos = state;
  busy = false;
  if (pending) return showPending();
  $('turn').className = pos.turn;
  drawPosition();
  drawMoves();
  card('focus');
  card('hint');
  card('reply');
  if (game.timeout) { report(); return status(game.timeout); }
  if (pos.over) {
    if (pos.turn === game.me && !solo()) say(`They played ${pos.history.at(-1)}. ${pos.reason}.`);
    report();
    status(pos.winner ? `${pos.winner === game.me ? 'You win' : 'Computer wins'} by ${pos.reason}.` : `Draw: ${pos.reason}.`);
    return;
  }
  if (!myTurn()) return computerMove(id);
  if (pos.opponent) {
    const { why,decision,text } = pos.opponent;
    game.notes[game.moves.length] = [why,decision+'. '+text];
    save();
  }
  runClock('mine');
  status(`Your move${pos.opening.name ? ` · ${pos.opening.name}` : ''}`);
  await offerHint();
}

async function computerMove(id) {
  busy = true;
  runClock('them');
  status('Computer is thinking…');
  const [reply] = await Promise.all([
    api('reply', { moves: game.moves, level: game.level, opening: opening() }),
    new Promise((r) => setTimeout(r, 500)),
  ]);
  if (id !== turnId) return;
  if (flag()) return;
  stopClock();
  increment('them');
  game.moves.push(reply.uci);
  game.notes[game.moves.length] = reply.why;
  save();
  await next();
}

async function play(uci) {
  if (busy || flag() || game.timeout) return;
  stopClock();
  const id = ++turnId;
  const before = [...game.moves];
  busy = true;
  hush();
  $('askHelp').hidden = true;
  // Show the move at once, then wait for the verdict.
  drawPosition({ fen: applyMove(pos.fen, uci), last: uci, check: false, movable: false });
  card('focus');
  card('hint');
  card('reply');
  drawVerdict(null);
  status('Checking your move…');
  const v = await api('judge', { moves: before, move: uci, opening: opening() });
  if (id !== turnId) return;
  if (!solo()) drawEval(v.eval);
  game.moves.push(uci);
  game.grades[game.moves.length] = v.grade;
  game.notes[game.moves.length] = [...v.reasons];
  if (v.story && v.best) game.notes[game.moves.length].push(`Try ${v.best.san}. ${v.best.why[0]}`);
  if (v.theme && !solo()) drawHabits().catch(console.error);
  if (!solo()) narrateVerdict(v,uci);
  if (v.best && v.story) {
    const reviews = stored('reviews', []);
    const id = 'review-' + before.join('-');
    const item = { id, moves:before, fen:pos.fen, turn:pos.turn, legal:pos.legal, check:pos.check,
      prompt:`You played ${v.san} here. Can you find the coach’s preferred move?`, v };
    store('reviews', [item, ...reviews.filter(r => r.id !== id)].slice(0,30));
  }
  if (!solo() && (v.grade === 'mistake' || v.grade === 'blunder')) {
    pending = { v, uci };
    return showPending();
  }
  increment('mine');
  save();
  if (!solo()) drawVerdict(v);
  await next();
}

function retry() {
  hush();
  delete game.grades[game.moves.length];
  game.moves.pop();
  pending = null;
  drawVerdict(null);
  next().catch(fail);
}

function keep() {
  const { v } = pending;
  hush();
  pending = null;
  increment('mine');
  save();
  if (!solo()) drawVerdict(v);
  next().catch(fail);
}

function takeBack() {
  if (pending) return retry();
  stopClock();
  game.timeout = null;
  hush();
  // Back to my previous turn.
  const parity = game.me === 'w' ? 0 : 1;
  do {
    delete game.grades[game.moves.length];
    game.moves.pop();
    const side = game.moves.length % 2 === parity ? 'mine' : 'them';
    if (game.clock) game.clock[side] = Math.max(0, game.clock[side] - game.clock.increment);
  } while (game.moves.length > parity && game.moves.length % 2 !== parity);
  save();
  drawVerdict(null);
  card('reply');
  resetEval();
  next().catch(fail);
}

function newGame() {
  hush();
  stopClock();
  const time = $('time').value;
  const [minutes, extra] = time.split('+').map(Number);
  const c = $('color').value;
  Object.assign(game, {
    time, timeout:null, grades:{}, notes:{},
    clock:minutes ? { mine:minutes*60000, them:minutes*60000, increment:extra*1000 } : null,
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
  $('new').onclick = () => { newGame(); window.scrollTo(0,0); };
  $('settings').onclick = () => $('playbar').scrollIntoView({ block:'start' });
  $('undo').onclick = takeBack;
  $('live').onclick = () => { hush(); next().catch(fail); };
  $('time').value = game.time || '0';
  $('askCoach').onclick = askCoach;
  $('revealMove').onclick = () => {
    if (!after() || !myTurn() || busy || pending || reviewing) return;
    $('askHelp').hidden = true;
    hush();
    showHint().catch(fail);
  };
  $('support').value = stored('coachingStyle', 'after');
  $('support').onchange = () => {
    store('coachingStyle', $('support').value);
    $('askHelp').hidden = true;
    if (after()) {
      hush();
      resetEval();
      card('reply');
      card('focus');
      card('hint');
    }
    drawHabits().catch(console.error);
    if (solo()) { hush(); resetEval(); card('reply'); if (!pending) drawVerdict(null); }
    if (!active || !myTurn() || busy || pending || reviewing) return;
    hintId++;
    drawPosition();
    card('focus');
    hush();
    Promise.resolve(offerHint()).catch(fail);
  };
}

export function activate() {
  active = true;
  board.onMove = (uci) => play(uci).catch(fail);
  drawHabits().then(next).catch(fail);
}

export function deactivate() {
  stopClock();
  active = false;
  turnId++;
  hush();
}
