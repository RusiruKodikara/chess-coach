// The one board both screens share: drawing, input and previews.
import { $, el, api, stored, store } from './ui.js';

import { chessman } from './art.js';
const names = { p:'pawn', n:'knight', r:'rook', b:'bishop', q:'queen', k:'king' };
const GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };

export function piecesFromFen(fen) {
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
let cue = null;
// Colors live in CSS so labels, outlines and arrows always match.
const tint = kind => 'var(--'+kind+')';
let render3d;
let use3d = stored('boardView', '2d') === '3d';
function fallback() {
  use3d = false;
  document.body.classList.remove('depth');
  $('depth').ariaPressed = 'false';
  $('depth').title = '3D needs WebGL 2. Using the flat board.';
  $('depth').disabled = true;
}
async function depth() {
  if (use3d && !render3d) {
    try {
      const { createTable } = await import('./pieces3d.js');
      render3d = createTable($('table'),fallback);
    } catch (err) {
      console.warn('3D board unavailable',err);
      fallback();
    }
  }
  document.body.classList.toggle('depth',use3d);
  $('depth').ariaPressed = String(use3d);
  draw();
}
$('depth').onclick = () => {
  use3d = !use3d;
  store('boardView',use3d ? '3d' : '2d');
  depth();
};

function paint() {
  const shown = previewing ?? view;
  if (candidate) return paintCandidate();
  const color = tint(cue?.kind || 'neutral');
  const squares = cue?.text.match(/[a-h][1-8]/g) || [];
  const move = cue?.uci;
  const annotated = !previewing && !selected && !shown.overlay && (move || squares.length);
  const arrows = annotated && move ? [{uci:move,color}] : shown.overlay ?? shown.arrows ?? [];
  drawArrows(arrows, annotated ? [...new Set(squares)] : [], color);
}

// Repaint only the SVG during speech, preserving keyboard focus and drags.
document.addEventListener('coach-cue', event => {
  cue = document.body.dataset.mode === 'play' ? null : event.detail;
  const caption = $('caption');
  caption.hidden = !cue;
  if (cue) {
    caption.dataset.kind = cue.kind || 'neutral';
    const title = cue.label || 'Coach';
    caption.children[0].textContent = cue.text === title+'.' ? 'Coach' : title;
    caption.children[1].textContent = cue.text;
  }
  paint();
});
let selected = null;
let cursor = 'e2';
let onMove = () => {};

function draw() {
  clearCandidate(false);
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
      if (selected === s || shown.focus === s) cls.push('selected');
      if (targets.includes(s)) cls.push('target');
      if (shown.check && p?.type === 'k' && p.color === turn) cls.push('check');
      const cell = el('button', { className: cls.join(' '), ariaLabel: `${s} ${p ? (p.color === 'w' ? 'white ' : 'black ') + names[p.type] : ''}` });
      cell.dataset.square = s;
      if (p) cell.append(el('span', { className: `piece ${p.color}`, innerHTML: chessman(p.type, p.color === 'w'), draggable: true }));
      if (f === files[0]) cell.append(el('span', { className: 'coord rank', textContent: r }));
      if (r === ranks[7]) cell.append(el('span', { className: 'coord file', textContent: f }));
      cells.push(cell);
    }
  }
  // One square at a time is in the tab order; redrawing keeps the keyboard's place.
  const held = $('board').contains(document.activeElement) ? document.activeElement.dataset.square : null;
  if (held) cursor = held;
  for (const cell of cells) cell.tabIndex = cell.dataset.square === cursor ? 0 : -1;
  $('board').replaceChildren(...cells);
  if (held) cells.find(cell => cell.dataset.square === held)?.focus({ preventScroll:true });
  if (use3d && render3d) render3d(map,flip,selected);
  $('board-area').classList.toggle('previewing', !!previewing);
  paint();
}

export function drawArrows(arrows, squares, tint, svg=$('arrows')) {
  const center = (s) => {
    const f = s.charCodeAt(0) - 97;
    const r = Number(s[1]) - 1;
    return view.flip ? [7.5 - f, r + 0.5] : [f + 0.5, 7.5 - r];
  };
  const marks = squares.map(square => {
    const [x,y] = center(square);
    return `<rect x="${x-.46}" y="${y-.46}" width=".92" height=".92" rx=".10" fill="${tint}" fill-opacity=".1" stroke="#172b2c" stroke-opacity=".55" stroke-width=".064"/>
      <rect x="${x-.46}" y="${y-.46}" width=".92" height=".92" rx=".10" fill="none" stroke="${tint}" stroke-width=".039"/>`;
  });
  svg.innerHTML = marks.join('') + arrows.map(({uci,color}) => {
    const [x1,y1]=center(uci.slice(0,2));
    const [x2,y2]=center(uci.slice(2,4));
    const dx=x2-x1, dy=y2-y1;
    const length=Math.hypot(dx,dy);
    if (!length) return '';
    // Knights travel the long leg first. A rounded corner keeps the two
    // legs visually connected even on the smaller analysis board.
    const knight=Math.abs(dx*dy)===2;
    const horizontal=Math.abs(dx)===2;
    const ux=knight ? (horizontal ? Math.sign(dx) : 0) : dx/length;
    const uy=knight ? (horizontal ? 0 : Math.sign(dy)) : dy/length;
    const vx=knight ? (horizontal ? 0 : Math.sign(dx)) : ux;
    const vy=knight ? (horizontal ? Math.sign(dy) : 0) : uy;
    const cornerX=x2-vx, cornerY=y2-vy;
    let path=`M${x1+.27*ux} ${y1+.27*uy}`;
    if (knight) {
      path+=` L${cornerX-.19*ux} ${cornerY-.19*uy} Q${cornerX} ${cornerY} ${cornerX+.19*vx} ${cornerY+.19*vy}`;
    }
    path+=` L${x2-.42*vx} ${y2-.42*vy}`;
    const angle=Math.atan2(vy,vx)*180/Math.PI;
    return `<g opacity=".9" stroke-linejoin="round" stroke-linecap="round">
      <path d="${path}" stroke="#13282b" stroke-opacity=".72" stroke-width=".132" fill="none"/>
      <path d="${path}" stroke="${color}" stroke-width=".089" fill="none"/>
      <path transform="translate(${x2} ${y2}) rotate(${angle})" d="M-.43 -.13 L-.16 0 L-.43 .13 Z" fill="${color}" stroke="#13282bb8" stroke-width=".022"/>
    </g>`;
  }).join('');
}

let run = 0;           // bumped to cancel a line that is playing out
const stop = () => { run++; };

function showStep(fen, uci, you) {
  selected = null;
  view.overlay = null;
  previewing = { fen, last: uci, arrows: [{ uci, color: tint(you ? 'good' : 'opponent') }] };
  $('board').dispatchEvent(new Event('position'));
  draw();
}

export const board = {
  get position() { return {fen:view.fen,flip:view.flip}; },
  get context() { return previewing ? null : view.context; },
  flip() {
    view.flip = !view.flip;
    draw();
    $('board').dispatchEvent(new Event('orientation'));
  },
  set onMove(fn) { onMove = fn; },

  /** Replace the real position; drops any preview. */
  show(next) {
    stop();
    previewing = null;
    selected = null;
    $('promo').hidden = true;
    const bottom = next.fen.split(' ')[1];
    if (next.context) {
      if (view.context && view.fen === next.fen) next.flip = view.flip;
      $('turn').className = bottom;
    }
    view = { arrows: [], legal: [], movable: false, flip: view.flip, check: false, last: null, ...next };
    $('board').dispatchEvent(new Event('position'));
    draw();
  },

  update(changes) {
    view = { ...view, ...changes };
    draw();
  },

  preview(fen, uci, you) {
    stop();
    showStep(fen, uci, you);
  },

  /** Step through a line, moving on once each step has been narrated. */
  async playOut(steps, onStep) {
    stop();
    const mine = run;
    for (let i = 0; i < steps.length && mine === run; i++) {
      showStep(steps[i].fen, steps[i].uci, steps[i].you);
      await Promise.all([onStep(i), new Promise((r) => setTimeout(r, 1100))]);
    }
  },

  endPreview() {
    stop();
    previewing = null;
    $('board').dispatchEvent(new Event('position'));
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
  clearCandidate();
  const box = $('promo');
  box.replaceChildren(...['q', 'r', 'b', 'n'].map((t) => el('button', {
    className: 'piece',
    textContent: GLYPH[t],
    ariaLabel: `promote to ${t}`,
    onclick: () => { box.hidden = true; selected = null; onMove(from + to + t); },
  })));
  box.hidden = false;
  box.firstElementChild.focus();
  return true;
}

$('board').addEventListener('click', (e) => {
  const s = e.target.closest('.sq')?.dataset.square;
  if (!s) return;
  // A click on a previewed position goes back to the real one.
  if (previewing) return board.endPreview();
  if (!canMove()) return;
  $('promo').hidden = true;
  if (selected && touch && view.context && candidate?.to !== s && showCandidate(s)) return;
  if (selected && tryMove(selected, s)) return;
  selected = selected !== s && hasMoves(s) ? s : null;
  draw();
});
$('board').addEventListener('dragstart', (e) => {
  const s = e.target.closest('.sq')?.dataset.square;
  if (!canMove() || !hasMoves(s)) return e.preventDefault();
  dragSource = s;
  e.dataTransfer.setData('text/plain', s);
});
$('board').addEventListener('dragover', e => {
  e.preventDefault();
  if (dragSource) showCandidate(e.target.closest('.sq')?.dataset.square,dragSource);
});
$('board').addEventListener('dragend', () => { dragSource = null; clearCandidate(); });
$('board').addEventListener('drop', (e) => {
  e.preventDefault();
  const to = e.target.closest('.sq')?.dataset.square;
  const from = e.dataTransfer.getData('text/plain');
  clearCandidate();
  if (to && from && from === dragSource && canMove()) tryMove(from, to);
  dragSource = null;
});

// A hover owns only its overlay and its copy of the position. It must never
// call onMove, disturb the promotion dialog or commit an old engine reply.
let candidate = null;
let touch = false;
let dragSource = null;
let timer;
const cache = new Map();
function clearCandidate(restore=true) {
  if (!candidate) return;
  clearTimeout(timer);
  candidate = null;
  $('lookahead').hidden = true;
  $('board').querySelectorAll('.ghost').forEach(n=>n.remove());
  $('board').querySelectorAll('.vacated,.arriving').forEach(n=>n.classList.remove('vacated','arriving'));
  if (restore) {
    if (use3d && render3d) render3d(piecesFromFen(view.fen),view.flip,selected);
    paint();
  }
}

function paintCandidate() {
  const { uci, info } = candidate;
  const arrows = [{ uci, color:tint('neutral') }];
  if (info?.reply) arrows.push({uci:info.reply.uci, color:tint(info.reply.danger ? 'danger' : 'opponent')});
  if (info?.risk) arrows.push({uci:info.risk.uci, color:tint('danger')});
  drawArrows(arrows, info?.lost.map(p=>p.square) || [], tint('loose'));
}

function previewText({uci,info,error}) {
  const box = $('lookahead');
  const row = (kind,title,text) => el('div', {className:kind},el('strong',{},title),text);
  const promo = uci[4] ? ' · queen preview' : '';
  const title = 'Preview · '+(info?.san || uci.slice(0,2)+' → '+uci.slice(2,4))+promo;
  const prompt = touch ? 'Tap again to play.' : 'Checking the reply…';
  box.hidden = false;
  if (!info) return box.replaceChildren(row('neutral',title,error || prompt));
  const loss = info.lost.map(p => {
    const count = p.left ? p.left+' defender'+(p.left===1?'':'s')+' left' : 'undefended';
    return p.piece+' on '+p.square+' ('+count+(p.attacked?', attacked':'')+')';
  });
  box.replaceChildren(row('neutral',title,info.outcome+(touch ? ' Tap again to play.' : '')));
  if (info.reply) box.append(row('loose','Protection',loss.length ? loss.join(', ') : 'No other piece loses a defender.'));
  if (info.reply) box.append(row(info.reply.danger ? 'danger':'opponent',
    (info.reply.danger ? 'Watch for ' : 'Possible reply · ')+info.reply.san,info.reply.text));
  if (info.risk) box.append(row('danger','Also '+info.risk.san,info.risk.text));
}

function showCandidate(to,from=selected) {
  if (candidate && candidate.to===to && candidate.from===from) return true;
  const options = canMove() && view.context && $('promo').hidden && from && to &&
    view.legal.filter(m=>m.startsWith(from+to));
  if (!options?.length) { clearCandidate(); return false; }
  clearCandidate(false);
  const uci=options.find(m=>m.endsWith('q')) || options[0];
  const key=view.fen+' '+uci+' '+JSON.stringify(view.context);
  const current=candidate={to,from,uci,info:cache.get(key)};
  const before=piecesFromFen(view.fen);
  const after=piecesFromFen(applyMove(view.fen,uci));
  for (const cell of $('board').children) {
    const s=cell.dataset.square;
    const p=after[s];
    if (before[s]?.type===p?.type && before[s]?.color===p?.color) continue;
    cell.classList.add('vacated');
    if (p) {
      cell.classList.add('arriving');
      cell.append(el('span',{className:'piece ghost',innerHTML:chessman(p.type,p.color==='w')}));
    }
  }
  if (use3d && render3d) render3d(after,view.flip,to);
  previewText(current);
  paintCandidate();
  if (!current.info) timer=setTimeout(async () => {
    try {
      const info=await api('preview',{...view.context,move:uci});
      if (cache.size >= 80) cache.delete(cache.keys().next().value);
      cache.set(key,info);
      current.info=info;
    } catch {
      current.error='Preview unavailable. Move away and try again.';
    }
    if (candidate !== current) return;
    previewText(current);
    paintCandidate();
  },140);
  return true;
}

$('board').addEventListener('pointerdown',e=>{ touch=e.pointerType==='touch'; });
$('board').addEventListener('pointerover',e=>{
  if (e.pointerType==='touch' || !selected || dragSource) return;
  showCandidate(e.target.closest('.sq')?.dataset.square);
});
$('board').addEventListener('pointerleave',e=>{
  if (e.pointerType!=='touch') clearCandidate();
});
$('board').addEventListener('focusin',e=>{
  cursor = e.target.dataset.square;
  for (const cell of $('board').children) cell.tabIndex = cell === e.target ? 0 : -1;
  if (selected && e.target.matches(':focus-visible')) showCandidate(e.target.dataset.square);
});
$('board').addEventListener('keydown',e=>{
  if (e.key==='Escape') { selected=null; $('promo').hidden=true; draw(); }
});
depth();
